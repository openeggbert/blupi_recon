// Games of the new code through all the screens that lead two to four players
// into one mission: connection, session, lobby, the mission, and one after the
// other leaving. Whatever carries their messages is given from outside.
#pragma once

#include "game/game.h"
#include "hub.h"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <format>
#include <functional>
#include <iostream>
#include <thread>

namespace blupi::together {

// For connections that must look at the game they belong to.
struct WatchesGame {
	virtual ~WatchesGame() = default;
	const Game* game = nullptr;
};

inline int failures = 0;
// Messages that travel through the system need a moment.
inline std::chrono::milliseconds pause_between_ticks{ 0 };

inline void expect(bool ok, const std::string& what)
{
	if (ok) return;
	++failures;
	std::cout << "FAILED: " << what << '\n';
}

// Which game they play, and where it is installed.
struct WhichGame { Edition edition = Edition::eggbert(); std::string folder = SB2_DATA; };
inline WhichGame which;

struct Seat {
	Seat(std::unique_ptr<Connection> c, const std::string& name) : storage(which.folder), connection(std::move(c)), game(which.edition, Texts(which.edition.data().rules.folder, which.edition.texts), storage, *connection)
	{
		game.player.name = name;
		if (auto* watcher = dynamic_cast<WatchesGame*>(connection.get())) watcher->game = &game;
	}

	// Presses the button of the screen that does this.
	bool press(const Command& c)
	{
		for (const ButtonLayout& b : ScreenLayouts::of_rules(game.world.data.rules).of(game.screen()).buttons) {
			if (b.command != c) continue;
			MouseState m{ b.position + Point{ 20, 20 }, true, false, false };
			game.mouse_move(m);
			game.mouse_down(m);
			m.left = false;
			game.mouse_up(m);
			return true;
		}
		return false;
	}
	bool press(Act a, int index = 0) { return press(Command{ a, index }); }
	bool open(ScreenId s) { return press(Command{ s, 0 }); }
	void type(const std::string& text) { for (const char c : text) game.type(c); }

	GameOnDisk storage;
	std::unique_ptr<Connection> connection;
	Game game;
};

inline std::string screen_of(const Seat& s) { return std::to_string(static_cast<int>(s.game.screen())); }

// `wire`: the connection of each player; 0 is the one who holds the session.
inline void play(const std::function<std::unique_ptr<Connection>(int player)>& wire, std::size_t count = 2)
{
	const std::vector<std::string> names{ "Anna", "Ben", "Cyril", "Dana" };
	std::vector<std::unique_ptr<Seat>> seats;
	for (std::size_t i = 0; i < count; ++i) seats.push_back(std::make_unique<Seat>(wire(static_cast<int>(i)), names[i]));
	Seat &anna = *seats[0], &ben = *seats[1];
	const auto tick = [&](int n = 1) {
		for (int i = 0; i < n; ++i) {
			for (const auto& s : seats) s->game.tick();
			if (pause_between_ticks.count() != 0) std::this_thread::sleep_for(pause_between_ticks);
		}
	};

	// Everybody plays on until it is so; what is expected is said afterwards.
	const auto until = [&](const auto& it_is_so) { for (int i = 0; i < 1000 && !it_is_so(); ++i) tick(); };
	const auto all = [&](const auto& so) { return std::ranges::all_of(seats, [&](const auto& s) { return so(s->game); }); };

	// Anna opens a session.
	expect(anna.open(ScreenId::Players), "title to players");
	expect(anna.open(ScreenId::Connections), "players to connections");
	expect(anna.game.screen() == ScreenId::Connections, "the screen of connections, not " + screen_of(anna));
	expect(anna.press(Act::Confirm), "choose the connection");
	expect(anna.game.screen() == ScreenId::Sessions, "the screen of sessions, not " + screen_of(anna));
	expect(anna.press(Act::NewSession), "new session");
	anna.type("Friday");
	tick();
	expect(anna.press(Act::Confirm), "create the session");
	expect(anna.game.screen() == ScreenId::Lobby, "the lobby, not " + screen_of(anna));

	// The others find and join it. Each waits for Anna's answers meanwhile, so
	// the games of those who are there must go on, as on their own computers.
	for (std::size_t i = 1; i < count; ++i) {
		Seat& s = *seats[i];
		std::atomic<bool> looking = true;
		std::vector<std::thread> other_computers;
		for (std::size_t j = 0; j < i; ++j)
			other_computers.emplace_back([&, j] {
				while (looking) {
					seats[j]->game.tick();
					std::this_thread::sleep_for(std::chrono::milliseconds(2));
				}
			});
		const bool at_sessions = s.open(ScreenId::Players) && s.open(ScreenId::Connections) && s.press(Act::Confirm);
		const std::vector<std::string> seen = s.game.sessions;
		const bool joined = at_sessions && s.press(Act::Confirm);
		looking = false;
		for (std::thread& t : other_computers) t.join();
		expect(at_sessions, names[i] + " to the sessions");
		expect(seen == std::vector<std::string>{ "Friday" }, names[i] + " sees the session");
		expect(joined, "join");
		expect(s.game.screen() == ScreenId::Lobby, names[i] + " in the lobby, not " + screen_of(s));
		tick(3);
	}
	tick(5);
	until([&] { return all([&](const Game& g) { return std::ranges::count_if(g.lobby.players, [](const LobbyPlayer& p) { return p.present; }) == static_cast<int>(count) && g.lobby.players[count - 1].name == names[count - 1]; }); });
	for (const auto& s : seats) {
		const Lobby& l = s->game.lobby;
		for (std::size_t i = 0; i < l.players.size(); ++i) {
			expect(l.players[i].present == (i < count), std::format("place {} at {}", i, s->game.player.name));
			if (i < count) expect(l.players[i].name == names[i] && l.players[i].team == static_cast<int>(i), std::format("place {}: {}, team {}", i, l.players[i].name, l.players[i].team));
		}
	}

	// Ben takes another colour, Anna another mission, all are ready.
	expect(ben.press(Act::Choose, 1), "Ben changes his team");
	tick(4);
	until([&] { return all([](const Game& g) { return g.lobby.players[1].team == 2; }); });
	for (const auto& s : seats) expect(s->game.lobby.players[1].team == 2, s->game.player.name + " sees Ben's team");
	expect(anna.press(Act::Next), "next mission");
	tick(4);
	until([&] { return all([](const Game& g) { return g.lobby.mission == 2; }); });
	for (const auto& s : seats) expect(s->game.lobby.mission == 2 && s->game.mission_found && s->game.map() != nullptr, s->game.player.name + " sees the mission and its picture");
	anna.type("hello");
	expect(anna.press(Act::Send), "send words");
	tick(4);
	expect(!anna.press(Act::Ready, 1) || !anna.game.lobby.players[1].ready, "nobody is made ready by another");
	// One after the other: the host tells the others the whole lobby as it knows
	// it, and undoes what it has not heard yet. The original did so too.
	for (std::size_t i = 0; i < count; ++i) {
		expect(seats[i]->press(Act::Ready, static_cast<int>(i)), names[i] + " is ready");
		tick(4);
		until([&] { return all([&](const Game& g) { return g.lobby.players[i].ready; }); });
	}
	for (const auto& s : seats) expect(s->game.lobby.all_ready(), s->game.player.name + " knows that all are ready");

	// The mission.
	const int kSecond = which.edition.data().rules.network_missions + 2;
	expect(anna.press(Act::Start), "start");
	tick(4);
	until([&] { return all([](const Game& g) { return g.screen() == ScreenId::Play; }); });
	for (const auto& s : seats) {
		const Game& g = s->game;
		expect(g.screen() == ScreenId::Play, g.player.name + " plays, not " + screen_of(*s));
		expect(g.mission_number() == kSecond, "the chosen mission");
		expect(g.world.progress.lives == 10, "ten lives");
	}
	expect(anna.game.world.net.team == 0 && ben.game.world.net.team == 2, "teams in the world");
	for (std::size_t i = 0; i < count; ++i) seats[i]->game.key_down(i % 2 == 0 ? KeyCode::Right : KeyCode::Left);
	tick(40);
	for (std::size_t i = 0; i < count; ++i) seats[i]->game.key_up(i % 2 == 0 ? KeyCode::Right : KeyCode::Left);
	tick(30);       // All stand still: what was told last is where they are.
	const auto sees = [&](std::size_t me, std::size_t other) {
		const RemotePlayer& seen = seats[me]->game.world.net.players[other];
		const World& there = seats[other]->game.world;
		return me == other || (seen.visible() && seen.position == there.player.position && seen.team == there.net.team);
	};
	until([&] {
		for (std::size_t me = 0; me < count; ++me)
			for (std::size_t other = 0; other < count; ++other)
				if (!sees(me, other)) return false;
		return true;
	});
	for (std::size_t me = 0; me < count; ++me) for (std::size_t other = 0; other < count; ++other) {
		if (me == other) continue;
		const RemotePlayer& seen = seats[me]->game.world.net.players[other];
		const World& there = seats[other]->game.world;
		expect(sees(me, other),
			std::format("{} sees {} at {},{} in team {}, who is at {},{} in team {}", names[me], names[other], seen.position.x, seen.position.y, seen.team, there.player.position.x, there.player.position.y, there.net.team));
	}
	DrawList picture;
	anna.game.draw(picture);
	expect(!picture.empty(), "a picture");

	// A pause is for all.
	anna.game.key_down(KeyCode::Pause);
	tick(4);
	until([&] { return all([](const Game& g) { return g.world.paused; }); });
	for (const auto& s : seats) expect(s->game.world.paused, s->game.player.name + " is paused too");
	anna.game.key_down(KeyCode::Pause);
	tick(4);
	until([&] { return all([](const Game& g) { return !g.world.paused; }); });
	for (const auto& s : seats) expect(!s->game.world.paused, s->game.player.name + " goes on");

	// One after the other gives up; Anna is the last and has won.
	for (std::size_t i = count - 1; i > 0; --i) {
		Seat& s = *seats[i];
		s.game.key_down(KeyCode::Escape);
		expect(s.game.screen() == ScreenId::Stop, names[i] + "'s pause screen, not " + screen_of(s));
		expect(s.press(Act::LeaveMission), names[i] + " leaves");
		expect(s.game.screen() == ScreenId::Players && s.game.kind != MissionKind::Network, names[i] + " is out");
		tick(5);
		until([&] {
			for (std::size_t j = 0; j < i; ++j)
				if (seats[j]->game.lobby.players[i].present || seats[j]->game.world.net.players[i].visible()) return false;
			return true;
		});
		for (std::size_t j = 0; j < i; ++j)
			expect(!seats[j]->game.lobby.players[i].present && !seats[j]->game.world.net.players[i].visible(), names[j] + " knows");
	}
	expect(!anna.game.world.notices.empty() || anna.game.world.player.action == Action::Win, "Anna is told");
	for (int i = 0; i < 400 && anna.game.screen() == ScreenId::Play; ++i) anna.game.tick();
	expect(anna.game.screen() != ScreenId::Play, "the mission ends for Anna: " + screen_of(anna));
}

} // namespace blupi::together
