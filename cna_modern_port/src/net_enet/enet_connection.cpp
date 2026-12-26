#include "net_enet/enet_connection.h"

#include <enet/enet.h>

#include <algorithm>
#include <charconv>
#include <thread>

namespace blupi {
namespace {

using Clock = std::chrono::steady_clock;
using std::chrono::milliseconds;

constexpr std::uint32_t kDiscoveryQuery = 0x51445442, kDiscoveryAnswer = 0x41445442;
constexpr milliseconds kLanPatience{ 300 }, kProbePatience{ 200 }, kFarProbePatience{ 5000 }, kJoinPatience{ 8000 }, kClosePatience{ 100 };

ENetBuffer buffer(void* data, std::size_t size)
{
	ENetBuffer b;
	b.data = data;
	b.dataLength = size;
	return b;
}
bool started_enet()
{
	static const bool ok = enet_initialize() == 0;
	return ok;
}
Peer peer_of(ENetPeer* p) { return reinterpret_cast<Peer>(p); }
ENetPeer* enet_of(Peer p) { return reinterpret_cast<ENetPeer*>(p); }

} // namespace

struct EnetConnection::Way final : Carrier {
	struct Found { Address address; std::string name; std::uint32_t epoch = 0; };

	Way(Session::Game game, std::uint64_t content) : session(*this, game, content) {}
	~Way() override { close(); }

	Session session;
	int port = kDefaultPort;
	std::vector<Address> elsewhere;
	std::vector<Found> found;
	ENetHost* host = nullptr;
	ENetPeer* holder = nullptr;                     // For who joined: the one who holds the session.
	ENetSocket discovery = ENET_SOCKET_NULL;        // For the holder: answers who asks on the local network.
	std::string player;

	void write(Peer to, const Bytes& b, bool guaranteed) override
	{
		ENetPacket* p = enet_packet_create(b.data(), b.size(), guaranteed ? ENET_PACKET_FLAG_RELIABLE : ENET_PACKET_FLAG_UNSEQUENCED);
		if (p && enet_peer_send(enet_of(to), guaranteed ? 0 : 1, p) < 0) enet_packet_destroy(p);
	}
	void dismiss(Peer peer) override { enet_peer_disconnect_later(enet_of(peer), 0); }

	void answer_discovery()
	{
		if (!session.holding() || discovery == ENET_SOCKET_NULL) return;
		std::uint8_t query[64];
		ENetAddress from{};
		for (int i = 0; i < 16; ++i) {
			ENetBuffer in = buffer(query, sizeof(query));
			if (enet_socket_receive(discovery, &from, &in, 1) != 12) break;
			if (get32(query, 0) != kDiscoveryQuery || get32(query, 4) != static_cast<std::uint32_t>(session.game()) || get32(query, 8) != Session::kVersion) continue;
			const std::string& name = session.name();
			Bytes answer(32 + name.size() + 1);
			put32(answer, 0, kDiscoveryAnswer);
			put32(answer, 4, static_cast<std::uint32_t>(session.game()));
			put32(answer, 8, Session::kVersion);
			put32(answer, 12, static_cast<std::uint32_t>(session.content()));
			put32(answer, 16, static_cast<std::uint32_t>(session.content() >> 32));
			put32(answer, 20, session.epoch());
			put32(answer, 24, static_cast<std::uint32_t>(port));
			answer[28] = session.started();
			answer[29] = static_cast<std::uint8_t>(session.player_count());
			std::ranges::copy(name, answer.begin() + 32);
			ENetBuffer out = buffer(answer.data(), answer.size());
			enet_socket_send(discovery, &from, &out, 1);
		}
	}

	void service(unsigned wait_ms = 0)
	{
		if (!host) return;
		answer_discovery();
		ENetEvent event{};
		for (int count = 0; count < 512 && enet_host_service(host, &event, count == 0 ? wait_ms : 0) > 0; ++count) {
			if (event.type == ENET_EVENT_TYPE_CONNECT) {
				// Given up after 5 to 10 seconds of silence, as the ports do.
				enet_peer_timeout(event.peer, 32, 5000, 10000);
				// When the delay grows ENet would drop what need not arrive, in a
				// pattern that can hit every move of one player. There is little
				// to send here: neither side shall do so, a port of the original
				// at the other end included.
				enet_peer_throttle_configure(event.peer, ENET_PEER_PACKET_THROTTLE_INTERVAL, ENET_PEER_PACKET_THROTTLE_ACCELERATION, 0);
				if (session.holding()) session.arrived(peer_of(event.peer));
				else session.ask_to_join(peer_of(event.peer), player);
			} else if (event.type == ENET_EVENT_TYPE_RECEIVE) {
				session.accept(peer_of(event.peer), event.packet->data, event.packet->dataLength, (event.packet->flags & ENET_PACKET_FLAG_RELIABLE) != 0);
				enet_packet_destroy(event.packet);
			} else if (event.type == ENET_EVENT_TYPE_DISCONNECT) {
				if (session.holding()) session.left(peer_of(event.peer));
				else session.lost("the holder of the session is gone");
			}
		}
		enet_host_flush(host);
	}

	void close()
	{
		if (host) {
			if (holder) enet_peer_disconnect_later(holder, 0);
			else for (std::size_t i = 0; i < host->peerCount; ++i)
				if (host->peers[i].state == ENET_PEER_STATE_CONNECTED) enet_peer_disconnect_later(&host->peers[i], 0);
			const auto pending = [&] {
				for (std::size_t i = 0; i < host->peerCount; ++i)
					if (host->peers[i].state != ENET_PEER_STATE_DISCONNECTED) return true;
				return false;
			};
			const auto deadline = Clock::now() + kClosePatience;
			while (pending() && Clock::now() < deadline) service(1);
			enet_host_flush(host);
			enet_host_destroy(host);
		}
		if (discovery != ENET_SOCKET_NULL) enet_socket_destroy(discovery);
		host = nullptr;
		holder = nullptr;
		discovery = ENET_SOCKET_NULL;
		session.close();
	}

	// Asks one computer whether it holds a session.
	void probe(const Address& address, milliseconds patience)
	{
		ENetAddress to{};
		to.port = static_cast<enet_uint16>(address.port);
		if (enet_address_set_host(&to, address.host.c_str()) < 0) return;
		ENetHost* asking = enet_host_create(nullptr, 1, 2, 0, 0);
		if (!asking) return;
		ENetPeer* peer = enet_host_connect(asking, &to, 2, 0);
		const auto deadline = Clock::now() + patience;
		for (bool done = false; peer && !done && Clock::now() < deadline;) {
			ENetEvent event{};
			if (enet_host_service(asking, &event, 1) <= 0) continue;
			if (event.type == ENET_EVENT_TYPE_CONNECT) {
				const char query[] = "probe";
				write(peer_of(peer), session.packet(Session::Kind::Query, 0, 0, query, sizeof(query)), true);
			} else if (event.type == ENET_EVENT_TYPE_RECEIVE) {
				const auto p = session.open(event.packet->data, event.packet->dataLength);
				if (p && p->same_version && p->same_content && p->kind == Session::Kind::Answer && p->size >= 21 && is_text(p->body + 20, p->size - 20))
					add({ address, reinterpret_cast<const char*>(p->body + 20), p->epoch });
				enet_packet_destroy(event.packet);
				done = true;
			} else if (event.type == ENET_EVENT_TYPE_DISCONNECT) {
				done = true;
			}
		}
		// Says good-bye: the holder has eight places and would keep this one for
		// seconds, and could take who joins next from the same address for us.
		if (peer) enet_peer_disconnect_now(peer, 0);
		enet_host_destroy(asking);
	}

	// Asks everybody on the local network at once.
	void discover()
	{
		if (port >= 65535) return;
		const ENetSocket socket = enet_socket_create(ENET_SOCKET_TYPE_DATAGRAM);
		if (socket == ENET_SOCKET_NULL) return;
		enet_socket_set_option(socket, ENET_SOCKOPT_BROADCAST, 1);
		enet_socket_set_option(socket, ENET_SOCKOPT_NONBLOCK, 1);
		Bytes query(12);
		put32(query, 0, kDiscoveryQuery);
		put32(query, 4, static_cast<std::uint32_t>(session.game()));
		put32(query, 8, Session::kVersion);
		for (const enet_uint32 where : { static_cast<enet_uint32>(ENET_HOST_BROADCAST), static_cast<enet_uint32>(ENET_HOST_TO_NET_32(0x7f000001)) }) {
			ENetAddress to{ where, static_cast<enet_uint16>(port + 1) };
			ENetBuffer out = buffer(query.data(), query.size());
			enet_socket_send(socket, &to, &out, 1);
		}
		const auto deadline = Clock::now() + kLanPatience;
		while (Clock::now() < deadline) {
			std::uint8_t answer[160];
			ENetAddress from{};
			ENetBuffer in = buffer(answer, sizeof(answer));
			const int n = enet_socket_receive(socket, &from, &in, 1);
			if (n <= 0) {
				std::this_thread::sleep_for(milliseconds(1));
				continue;
			}
			const auto size = static_cast<std::size_t>(n);
			if (size < 34 || get32(answer, 0) != kDiscoveryAnswer || get32(answer, 4) != static_cast<std::uint32_t>(session.game()) || get32(answer, 8) != Session::kVersion || !is_text(answer + 32, size - 32)) continue;
			const std::uint64_t theirs = get32(answer, 12) | static_cast<std::uint64_t>(get32(answer, 16)) << 32;
			const std::uint32_t game_port = get32(answer, 24);
			if (theirs != session.content() || answer[28] != 0 || answer[29] >= Session::kSeats || game_port == 0 || game_port > 65535) continue;
			char ip[64]{};
			if (enet_address_get_host_ip(&from, ip, sizeof(ip)) < 0) continue;
			add({ { ip, static_cast<int>(game_port) }, reinterpret_cast<const char*>(answer + 32), get32(answer, 20) });
		}
		enet_socket_destroy(socket);
	}

	void add(Found f)
	{
		if (std::ranges::none_of(found, [&](const Found& other) { return other.epoch == f.epoch; })) found.push_back(std::move(f));
	}
};

EnetConnection::EnetConnection(Session::Game game, std::uint64_t content, int port, std::vector<Address> elsewhere) : way_(std::make_unique<Way>(game, content))
{
	way_->port = port;
	way_->elsewhere = std::move(elsewhere);
}

EnetConnection::~EnetConnection() = default;

std::vector<std::string> EnetConnection::services() { return { "Native network (UDP)" }; }

std::optional<std::vector<std::string>> EnetConnection::find_sessions()
{
	std::vector<std::string> names;
	way_->found.clear();
	if (!started_enet()) return names;
	way_->discover();
	way_->probe({ "127.0.0.1", way_->port }, kProbePatience);
	for (const Address& a : way_->elsewhere) way_->probe(a, kFarProbePatience);
	for (const Way::Found& f : way_->found) names.push_back(f.name);
	return names;
}

bool EnetConnection::join(int number, const std::string& player)
{
	Way& w = *way_;
	if (number < 0 || number >= static_cast<int>(w.found.size()) || player.size() > 19 || !started_enet()) return false;
	const Way::Found target = w.found[static_cast<std::size_t>(number)];
	w.close();
	w.session.error.clear();
	ENetAddress to{};
	to.port = static_cast<enet_uint16>(target.address.port);
	if (enet_address_set_host(&to, target.address.host.c_str()) < 0) return false;
	w.host = enet_host_create(nullptr, 1, 2, 0, 0);
	if (!w.host) return false;
	w.holder = enet_host_connect(w.host, &to, 2, 0);
	w.player = player;
	const auto deadline = Clock::now() + kJoinPatience;
	while (w.holder && !w.session.active() && w.session.error.empty() && Clock::now() < deadline) w.service(2);
	if (w.session.active()) return true;
	if (w.session.error.empty()) w.session.error = "join timed out";
	w.close();
	return false;
}

bool EnetConnection::create(const std::string& name, const std::string& player)
{
	Way& w = *way_;
	w.close();
	w.session.error.clear();
	if (!started_enet() || name.empty() || name.size() > 99 || player.size() > 19) return false;
	ENetAddress here{ ENET_HOST_ANY, static_cast<enet_uint16>(w.port) };
	w.host = enet_host_create(&here, 8, 2, 0, 0);
	if (!w.host) {
		w.session.error = "cannot bind UDP port";
		return false;
	}
	w.session.hold(name);
	if (w.port < 65535) {
		w.discovery = enet_socket_create(ENET_SOCKET_TYPE_DATAGRAM);
		ENetAddress any{ ENET_HOST_ANY, static_cast<enet_uint16>(w.port + 1) };
		if (w.discovery != ENET_SOCKET_NULL && (enet_socket_set_option(w.discovery, ENET_SOCKOPT_REUSEADDR, 1) < 0
			|| enet_socket_set_option(w.discovery, ENET_SOCKOPT_NONBLOCK, 1) < 0 || enet_socket_bind(w.discovery, &any) < 0)) {
			enet_socket_destroy(w.discovery);
			w.discovery = ENET_SOCKET_NULL;
		}
	}
	return true;
}

void EnetConnection::leave() { way_->close(); }
bool EnetConnection::is_host() const { return way_->session.holding(); }
std::uint32_t EnetConnection::my_id() const { return way_->session.id(); }
const std::string& EnetConnection::error() const { return way_->session.error; }

void EnetConnection::send(const Bytes& message, bool guaranteed)
{
	way_->session.send(message, guaranteed);
	if (way_->host) enet_host_flush(way_->host);
}

std::optional<Connection::Received> EnetConnection::receive()
{
	way_->service();
	return way_->session.next();
}

bool EnetConnection::parse(const std::string& text, Address& out)
{
	const auto colon = text.find(':');
	out.host = text.substr(0, colon);
	if (out.host.empty()) return false;
	if (colon == std::string::npos) return true;
	const char *first = text.data() + colon + 1, *last = text.data() + text.size();
	const auto [end, error] = std::from_chars(first, last, out.port);
	return error == std::errc{} && end == last && out.port > 0 && out.port <= 65535;
}

} // namespace blupi
