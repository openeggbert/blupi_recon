// The new game as the second player of another program, in real time: of the
// port of the original (tests/meet_program.sh starts both) or of this same one
// on another computer (tests/two_computers.sh).
//   meet_program <installed game> <first|second game> <host|join> <port> <folder for a picture> [leaves]
#define SB2_DATA ""
#include "together.h"

#include "net/fingerprint.h"
#include "net_enet/enet_connection.h"
#include "render/software.h"

#include <cstring>
#include <fstream>

using namespace blupi;
using namespace blupi::together;

int main(int argc, char** argv)
{
	if (argc < 6) return 2;
	const std::string folder = argv[1];
	const bool first_game = std::strcmp(argv[2], "first") == 0, hosts = std::strcmp(argv[3], "host") == 0;
	const int port = std::atoi(argv[4]);
	which = { first_game ? Edition::first_blupi() : Edition::eggbert(), folder };
	GameOnDisk data(folder);
	Seat me(std::make_unique<EnetConnection>(first_game ? Session::Game::First : Session::Game::Second, content_fingerprint(data, which.edition.data().rules, which.edition.family), port), "Modern");
	Game& g = me.game;

	auto next = std::chrono::steady_clock::now();
	const auto tick = [&] {
		next += std::chrono::milliseconds(1000 / kTicksPerSecond);
		std::this_thread::sleep_until(next);
		g.tick();
	};
	const auto wait = [&](const char* what, int seconds, const auto& until) {
		const auto patience = std::chrono::steady_clock::now() + std::chrono::seconds(seconds);
		while (std::chrono::steady_clock::now() < patience) {
			if (until()) {
				std::cout << "  " << what << std::endl;
				return true;
			}
			tick();
		}
		expect(false, std::string("waited in vain: ") + what + " (screen " + screen_of(me) + ")");
		return false;
	};
	const auto done = [&] { std::cout << (failures == 0 ? "  met\n" : "  did not meet\n"); return failures == 0 ? 0 : 1; };

	me.open(ScreenId::Players);
	me.open(ScreenId::Connections);
	me.press(Act::Confirm);
	int my_place = 0;
	if (hosts) {
		me.press(Act::NewSession);
		me.type("Modern session");
		tick();
		me.press(Act::Confirm);
		if (!wait("holds a session", 2, [&] { return g.screen() == ScreenId::Lobby; })) return done();
	} else {
		my_place = 1;
		const bool found = wait("found the session of the port", 25, [&] {
			if (!g.sessions.empty()) return true;
			me.press(Act::Refresh);
			next = std::chrono::steady_clock::now();
			return false;
		});
		if (!found) return done();
		me.press(Act::Confirm);
		if (!wait("joined it", 3, [&] { return g.screen() == ScreenId::Lobby; })) return done();
	}
	if (!wait("both are in the lobby", 25, [&] { return g.lobby.players[0].present && g.lobby.players[1].present; })) return done();
	std::cout << std::format("  names: {}, {}\n", g.lobby.players[0].name, g.lobby.players[1].name);
	me.press(Act::Ready, my_place);
	if (!wait("both are ready", 15, [&] { return g.lobby.all_ready() || g.screen() == ScreenId::Play; })) return done();
	if (hosts) {
		tick();
		me.press(Act::Start);
	}
	if (!wait("the mission has started", 10, [&] { return g.screen() == ScreenId::Play; })) return done();

	const auto other = [&]() -> const RemotePlayer& { return g.world.net.players[static_cast<std::size_t>(1 - my_place)]; };
	if (!wait("sees the other player", 5, [&] { return other().visible(); })) return done();
	const Point where = other().position, mine = g.world.player.position;
	g.key_down(KeyCode::Right);
	wait("the other player moves", 10, [&] { return other().position.x != where.x; });
	for (int i = 0; i < 20; ++i) tick();
	g.key_up(KeyCode::Right);
	expect(g.world.player.position != mine, "moves himself");
	std::cout << std::format("  the other went from {},{} to {},{}\n", where.x, where.y, other().position.x, other().position.y);

	PictureBook book(me.storage, g.world.data);
	DrawList list;
	g.draw(list);
	Bitmap picture = Bitmap::filled(kViewWidth, kViewHeight, 0, 0, 0, 255);
	render(picture, { &list, g.background(), nullptr }, book);
	const Bytes file = save_bitmap(picture);
	std::ofstream(std::string(argv[5]) + "/modern.bmp", std::ios::binary).write(reinterpret_cast<const char*>(file.data()), static_cast<std::streamsize>(file.size()));

	if (argc > 6) {
		g.key_down(KeyCode::Escape);
		expect(me.press(Act::LeaveMission) && g.screen() == ScreenId::Players, "leaves");
		for (int i = 0; i < 10; ++i) tick();
		return done();
	}
	// The other one gives up at the end; that must arrive.
	wait("the other player is gone", 30, [&] { return !g.lobby.players[static_cast<std::size_t>(1 - my_place)].present || g.world.player.action == Action::Win; });
	return done();
}
