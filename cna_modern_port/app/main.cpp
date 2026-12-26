// Speedy Blupi and Speedy Eggbert, the first and the second game, rewritten. Needs the installed original
// for its pictures, sounds and missions.
#include "app.h"
#include "system.h"

#include "game/disk_storage.h"
#include "net/fingerprint.h"
#include "net/ways.h"
#ifdef BLUPI_HAS_NET
#include "net_enet/enet_connection.h"
#include "net_enet/room_connection.h"

#include "CNA/Input/Clipboard.hpp"
#endif

#include <cstdlib>
#include <iostream>

namespace {

using namespace blupi;
namespace fs = std::filesystem;

const char* kUsage = R"(blupi [options]
  --game <folder>        the installed original (with DATA, IMAGE08, IMAGE16, SOUND);
                         otherwise $BLUPI_GAME, or the folder "game" beside the program
  --user <folder>        where players, saved games and own missions are kept
  --edition <name>       which game is in that folder. The second game: eggbert
                         (the default), blupi-en, blupi-de, blupi-fr. The first:
                         blupi1-us, blupi1-de, blupi1-fr, eggbert1-en, -de, -es,
                         -fr, -it, -pt. And what was given away or sold with
                         parts of it locked: blupi1-demo (of June 1998),
                         eggbert1-demo, eggbert1-value
  --sound-font <file>    instruments for the music (a .sf2 file); otherwise
                         $BLUPI_SOUND_FONT, or soundfont.sf2 in the game folder
  --net <host[:port]>    another computer where a game of several players is
                         looked for, besides this one and the local network
  --port <number>        where games of several players are held (28640)
  --server <address>     the Free Direct server for playing over the Internet:
                         a name with or without a port, ws://... or wss://...
                         (wss://fds.openeggbert.com); $BLUPI_NET_PASSWORD is its
                         password, if it has one
  --room <name>          a room of that server to be offered. While the game is
                         in a room, its name is in the title of the window, and
                         F8 copies it; the others copy it as well, and their
                         game offers the room in the list of connections
  --window <W>x<H>       the size of the window; the default is 1280x960
  --full-screen          (F11 changes it while playing)
  --wide                 show more of the world in a wide window (F10)
  --smooth               motion between the 20 steps a second of the game (F9)
)";

fs::path first_existing(std::initializer_list<fs::path> candidates)
{
	std::error_code error;
	for (const fs::path& p : candidates)
		if (!p.empty() && fs::exists(p, error)) return p;
	return {};
}

} // namespace

int main(int argc, char** argv)
{
	app::Options options;
	fs::path game = std::getenv("BLUPI_GAME") ? std::getenv("BLUPI_GAME") : "", user;
	fs::path sound_font = std::getenv("BLUPI_SOUND_FONT") ? std::getenv("BLUPI_SOUND_FONT") : "";
	std::string edition_name, net, server = "wss://fds.openeggbert.com", room;
	int port = 0;
	for (int i = 1; i < argc; ++i) {
		const std::string option = argv[i];
		const auto value = [&]() -> std::string { return i + 1 < argc ? argv[++i] : ""; };
		if (option == "--game") game = value();
		else if (option == "--user") user = value();
		else if (option == "--sound-font") sound_font = value();
		else if (option == "--net") net = value();
		else if (option == "--port") port = std::atoi(value().c_str());
		else if (option == "--server") server = value();
		else if (option == "--room") room = value();
		else if (option == "--full-screen") options.full_screen = true;
		else if (option == "--wide") options.wide = true;
		else if (option == "--smooth") options.smooth = true;
		else if (option == "--edition") {
			edition_name = value();
			const auto edition = Edition::named(edition_name);
			if (!edition) return app::tell("No such edition: " + edition_name + "\n" + kUsage), 2;
			options.edition = *edition;
		} else if (option == "--window") {
			const std::string size = value();
			const auto x = size.find('x');
			if (x == std::string::npos) return app::tell(kUsage), 2;
			options.window = { std::max(std::atoi(size.c_str()), 320), std::max(std::atoi(size.c_str() + x + 1), 240) };
		} else {
			app::tell(kUsage);
			return option == "--help" ? 0 : 2;
		}
	}
	const fs::path beside = fs::path(argv[0]).parent_path();
	if (game.empty()) game = first_existing({ beside / "game", "game" });
	// The two games write files of the same names that are not the same inside.
	if (user.empty()) {
		user = app::user_folder();
		if (options.edition.release != Release::Full) user /= edition_name;             // What a demo saves is of no use elsewhere.
		else if (options.edition.first_game) user /= "first-game";
	}
	DiskStorage storage(game, user);
	if (!storage.has_game()) {
		app::tell("The installed game was not found" + (game.empty() ? "" : " in " + game.string()) + ".\n" + kUsage);
		return 1;
	}
	options.sound_font = first_existing({ sound_font, game / "soundfont.sf2", beside / "soundfont.sf2",
#ifdef BLUPI_SOUND_FONT
		BLUPI_SOUND_FONT,
#endif
	});
	if (options.sound_font.empty()) std::cerr << "No instruments for the music: it stays silent (see --sound-font).\n";

	try {
		Ways ways;
#ifdef BLUPI_HAS_NET
		const std::uint64_t content = content_fingerprint(storage, options.edition.data().rules, options.edition.family);
		const auto which = options.edition.first_game ? Session::Game::First : Session::Game::Second;
		std::vector<EnetConnection::Address> elsewhere;
		EnetConnection::Address address;
		if (!net.empty() && EnetConnection::parse(net, address)) elsewhere.push_back(address);
		ways.add(std::make_unique<EnetConnection>(which, content, port != 0 ? port : EnetConnection::kDefaultPort, elsewhere));
		const char* password = std::getenv("BLUPI_NET_PASSWORD");
		auto rooms = std::make_unique<RoomConnection>(which, options.edition.family, content, RoomConnection::Options{ server, password ? password : "", room });
		rooms->pasted = [] { return CNA::Input::Clipboard::GetTextEXT(); };
		options.room = [r = rooms.get()] { return r->room(); };
		ways.add(std::move(rooms));
#endif
		app::App app(options, storage, ways);
		app.Run();
	} catch (const std::exception& e) {
		app::tell(std::string("blupi: ") + e.what() + '\n');
		return 1;
	}
	return 0;
}
