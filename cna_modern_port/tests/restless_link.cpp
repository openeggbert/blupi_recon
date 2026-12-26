// A link whose delay changes all the time but which loses nothing: what one
// player says must reach the other, also what is not sent again when lost.
// ENet would drop such messages by itself when the delay grows (its
// "throttle"), in a fixed pattern that can hit one player's moves only.
#include "net_enet/enet_connection.h"

#include <enet/enet.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <format>
#include <iostream>
#include <map>
#include <random>
#include <thread>

using namespace blupi;
using Clock = std::chrono::steady_clock;
using std::chrono::milliseconds;

namespace {

// Stands between one guest and the holder and holds every datagram back.
class RestlessLink {
public:
	RestlessLink(int here, int holder) : holder_{ ENET_HOST_TO_NET_32(0x7f000001), static_cast<enet_uint16>(holder) }
	{
		to_guests_ = open(here);
		ok = to_guests_ != ENET_SOCKET_NULL;
		worker_ = std::thread([this] { run(); });
	}
	~RestlessLink()
	{
		stop_ = true;
		worker_.join();
		enet_socket_destroy(to_guests_);
		for (const Guest& g : guests_) enet_socket_destroy(g.to_holder);
	}
	bool ok = false;

private:
	struct Held { ENetSocket through; ENetAddress to; Bytes bytes; };
	// Each has a socket of its own towards the holder, as behind a router.
	struct Guest { ENetAddress address; ENetSocket to_holder; };

	static ENetSocket open(int port)
	{
		const ENetSocket s = enet_socket_create(ENET_SOCKET_TYPE_DATAGRAM);
		const ENetAddress a{ ENET_HOST_ANY, static_cast<enet_uint16>(port) };
		enet_socket_set_option(s, ENET_SOCKOPT_NONBLOCK, 1);
		if (enet_socket_bind(s, &a) == 0) return s;
		enet_socket_destroy(s);
		return ENET_SOCKET_NULL;
	}
	const Guest& guest_at(const ENetAddress& a)
	{
		const auto it = std::ranges::find_if(guests_, [&](const Guest& g) { return g.address.host == a.host && g.address.port == a.port; });
		return it != guests_.end() ? *it : guests_.emplace_back(a, open(0));
	}

	void run()
	{
		std::mt19937 random(1);
		std::multimap<Clock::time_point, Held> held;
		while (!stop_) {
			const auto now = Clock::now();
			// Calm at first, so that ENet takes a short delay for granted.
			const bool trouble = now - since_ > std::chrono::seconds(6);
			std::uint8_t bytes[2048];
			ENetBuffer in{};
			in.data = bytes;
			in.dataLength = sizeof(bytes);
			ENetAddress from{};
			const auto hold = [&](ENetSocket through, const ENetAddress& to, int n) { held.emplace(now + milliseconds(trouble ? 20 + random() % 100 : 1), Held{ through, to, Bytes(bytes, bytes + n) }); };
			for (int n; (n = enet_socket_receive(to_guests_, &from, &in, 1)) > 0;) hold(guest_at(from).to_holder, holder_, n);
			for (const Guest& g : guests_)
				for (int n; (n = enet_socket_receive(g.to_holder, &from, &in, 1)) > 0;) hold(to_guests_, g.address, n);
			for (auto it = held.begin(); it != held.end() && it->first <= now; it = held.erase(it)) {
				ENetBuffer out{};
				out.data = it->second.bytes.data();
				out.dataLength = it->second.bytes.size();
				enet_socket_send(it->second.through, &it->second.to, &out, 1);
			}
			std::this_thread::sleep_for(milliseconds(1));
		}
	}

	const Clock::time_point since_ = Clock::now();
	ENetAddress holder_;
	ENetSocket to_guests_ = ENET_SOCKET_NULL;
	std::vector<Guest> guests_;
	std::atomic<bool> stop_ = false;
	std::thread worker_;
};

} // namespace

int main()
{
	enet_initialize();
	const int port = 27000 + static_cast<int>(std::random_device{}() % 200) * 4;
	EnetConnection holder(Session::Game::Second, 1, port), guest(Session::Game::Second, 1, port + 2, { { "127.0.0.1", port + 3 } });
	const RestlessLink link(port + 3, port);
	if (!link.ok || !holder.create("Friday", "Anna")) {
		std::cout << "no session: " << holder.error() << '\n';
		return 1;
	}
	std::atomic<bool> joined = false;
	std::thread other([&] { while (!joined) { holder.receive(); std::this_thread::sleep_for(milliseconds(1)); } });
	const auto seen = guest.find_sessions();
	const bool ok = seen && seen->size() == 1 && guest.join(0, "Ben");
	joined = true;
	other.join();
	if (!ok) {
		std::cout << "not joined: " << guest.error() << '\n';
		return 1;
	}
	holder.send({ 2, 7 }, true);            // The mission starts.

	// Both tell their place 300 times a second, and now and then something that
	// must arrive: by the answers to that ENet measures the delay.
	const Bytes place(60, 1), event(61, 1);
	int told = 0, holder_heard = 0, guest_heard = 0;
	const auto hear = [&] {
		while (const auto r = holder.receive()) holder_heard += r->message.size() == 60;
		while (const auto r = guest.receive()) guest_heard += r->message.size() == 60;
	};
	const auto end = Clock::now() + std::chrono::seconds(12);
	while (Clock::now() < end) {
		holder.send(place, false);
		guest.send(place, false);
		if (++told % 10 == 0) {
			holder.send(event, true);
			guest.send(event, true);
		}
		hear();
		std::this_thread::sleep_for(milliseconds(3));
	}
	for (int i = 0; i < 300; ++i) {
		hear();
		std::this_thread::sleep_for(milliseconds(1));
	}
	std::cout << std::format("each told {} times where it is; the holder heard {}, the guest {}\n", told, holder_heard, guest_heard);
	// ENet refuses a few that were overtaken by hundreds of newer ones.
	return holder_heard > told * 98 / 100 && guest_heard > told * 98 / 100 ? 0 : 1;
}
