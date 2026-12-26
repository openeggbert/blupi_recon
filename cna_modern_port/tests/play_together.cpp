// Not a comparison with the original: games of the new code alone, led
// through the screens into one mission (tests/together.h), in one program, by
// UDP, and through a room of a Free Direct server where one is given
// (tests/with_server.sh). The mission itself is compared by compare_network.
//   play_together [ws://<server> [<password>]]
#include "net/fingerprint.h"
#include "net/ways.h"
#include "net_enet/enet_connection.h"
#include "net_enet/room_connection.h"
#include "together.h"

#include <random>

using namespace blupi;

namespace {

void both_games(const std::string& how, const std::function<std::unique_ptr<Connection>(int)>& wire)
{
	const auto one = [&](const std::string& game) {
		for (std::size_t players = 2; players <= 4; ++players) {
			const int before = together::failures;
			together::play(wire, players);
			std::cout << std::format("{}, {} players {}: {}\n", game, players, how, together::failures == before ? "ok" : std::format("{} FAILURES", together::failures - before));
		}
	};
	together::which = {};
	one("the second game");
#ifdef SB1_DATA
	together::which = { Edition::first_blupi(), SB1_DATA };
	one("the first game");
#endif
}

Session::Game game() { return together::which.edition.first_game ? Session::Game::First : Session::Game::Second; }
std::uint64_t content()
{
	GameOnDisk data(together::which.folder);
	return content_fingerprint(data, together::which.edition.data().rules, together::which.edition.family);
}

} // namespace

int main(int argc, char** argv)
{
	if (argc > 1) {
		std::string room;
		const std::string server = argv[1], password = argc > 2 ? argv[2] : "";
		together::pause_between_ticks = std::chrono::milliseconds(3);
		both_games("in a room", [&](int player) -> std::unique_ptr<Connection> {
			if (player == 0) room.clear();
			// The holder's way is among others and must be found there.
			auto way = std::make_unique<RoomConnection>(game(), together::which.edition.family, content(), RoomConnection::Options{ player == 0 ? server : "ws://127.0.0.1:9", password, "" });
			RoomConnection* const holder = player == 0 ? way.get() : nullptr;
			static RoomConnection* the_holder;
			if (holder) the_holder = holder;
			else way->pasted = [server] { return "Come here: https://example.org/play/?server=" + server + "&room=" + the_holder->room(); };
			auto ways = std::make_unique<Ways>();
			ways->add(std::move(way));
			ways->add(std::make_unique<NoConnection>());
			return ways;
		});
		return together::failures == 0 ? 0 : 1;
	}
	Hub hub;
	both_games("in one program", [&](int) { return std::make_unique<HubConnection>(hub); });
	int port = 28000 + static_cast<int>(std::random_device{}() % 200) * 4;      // Every test program has numbers of its own: they may run together.
	together::pause_between_ticks = std::chrono::milliseconds(2);
	both_games("by UDP", [&](int player) {
		if (player == 0) port += 2;
		return std::make_unique<EnetConnection>(game(), content(), port);
	});
	return together::failures == 0 ? 0 : 1;
}
