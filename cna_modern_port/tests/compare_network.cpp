// Two to four players in one mission: each once in the historical game and
// once in the new one. Every packet the old group sends, the new group must
// send as well, and after every tick each world must be what it is in the
// other group.
#include "arena.h"
#include "files/mission_file.h"
#include "net/play.h"
#include "oracle/oracle.h"
#include "sim/progress.h"
#include "snapshot_of_world.h"
#include "which_game.h"

#include <algorithm>
#include <cstring>
#include <deque>
#include <format>
#include <iostream>
#include <random>

using namespace blupi;

namespace {

constexpr int kMostPlayers = 4;
// The missions for several players.
const int kFirstMission = game_data().rules.network_missions + 1, kLastMission = game_data().rules.network_missions + game_data().rules.network_mission_count;
const char* const kNames[kMostPlayers] = { "Anna", "Ben", "Cyril", "Dana" };

// What a player hears from the other, and what he sent.
class Wire final : public Connection {
public:
	std::vector<std::string> services() override { return {}; }
	bool connect(int) override { return true; }
	std::optional<std::vector<std::string>> find_sessions() override { return std::nullopt; }
	bool join(int, const std::string&) override { return true; }
	bool create(const std::string&, const std::string&) override { return true; }
	void leave() override {}
	bool is_host() const override { return id == 1; }
	std::uint32_t my_id() const override { return id; }
	void send(const Bytes& message, bool guaranteed) override { sent.push_back({ message, guaranteed }); }
	std::optional<Received> receive() override
	{
		if (inbox.empty()) return std::nullopt;
		Received r = std::move(inbox.front());
		inbox.pop_front();
		return r;
	}

	std::uint32_t id = 0;
	std::vector<Oracle::Packet> sent;
	std::deque<Received> inbox;
};

struct Keys6 {
	std::mt19937 rng;
	int left = 0, keys = 0;
	int pick(int n) { return static_cast<int>(rng() % static_cast<unsigned>(n)); }
	int next()
	{
		if (left-- > 0) return keys;
		left = 1 + pick(25);
		keys = 0;
		const int way = pick(10);
		if (way < 5) keys |= Oracle::Right;
		else if (way < 8) keys |= Oracle::Left;
		if (pick(3) == 0) keys |= Oracle::Jump;
		if (pick(6) == 0) keys |= Oracle::Up;
		if (pick(6) == 0) keys |= Oracle::Down;
		if (pick(6) == 0) keys |= Oracle::Fire;
		if (pick(12) == 0) keys = pick(64);
		return keys;
	}
};

struct Plan {
	int mission = 0;                // 0: a random arena.
	unsigned seed = 1;
	int ticks = 1500;
	int lost_of_100 = 0;            // Packets that need not arrive and do not.
	bool same_team = false;         // Two and two of four.
	int players = 2;
};

bool run(const Plan& plan, long& ticks_compared, long& packets_compared)
{
	const int mission = plan.mission == 0 ? kFirstMission : plan.mission;
	const std::string name = std::format("world{:03}.blp", mission);
	const int kPlayers = plan.players;
	const int teams[kMostPlayers] = { 0, plan.same_team ? 0 : 1, plan.same_team ? 3 : 2, 3 };

	std::unique_ptr<Oracle> old[kMostPlayers];
	std::unique_ptr<World> fresh[kMostPlayers];
	Wire wires[kMostPlayers];
	Lobby lobbies[kMostPlayers];
	Keys6 keys[kMostPlayers];
	for (unsigned i = 0; i < kMostPlayers; ++i) keys[i].rng.seed(plan.seed + 7777 * i);
	std::mt19937 fate(plan.seed + 99);

	for (int i = 0; i < kPlayers; ++i) {
		old[i] = std::make_unique<Oracle>();
		Oracle& o = *old[i];
		o.set_folder(missions_folder().string());
		if (plan.mission == 0) o.provide(name, random_arena(plan.seed, game_data()));
		for (int p = 0; p < kPlayers; ++p) o.set_player(p, true, teams[p], kNames[p]);
		if (!o.start_together(mission, teams[i], i == 0)) return true;       // No such mission.

		fresh[i] = std::make_unique<World>(game_data());
		World& w = *fresh[i];
		load_mission(w, o.written(name));
		w.net.active = true;
		w.net.team = teams[i];
		w.net.host = i == 0;
		for (int p = 0; p < kPlayers; ++p) {
			w.net.players[static_cast<std::size_t>(p)].present = true;
			w.net.players[static_cast<std::size_t>(p)].team = teams[p];
			lobbies[i].players[static_cast<std::size_t>(p)] = { .present = true, .ready = true, .id = static_cast<std::uint32_t>(p + 1), .team = teams[p], .name = kNames[p] };
		}
		adapt_doors(w, false, mission);
		w.prepare_play(true);
		w.change_stage(Stage::Play);
		w.random.seed(1);
		w.time = 0;
		wires[i].id = static_cast<std::uint32_t>(i + 1);
		o.leave();
	}

	const PlayTexts texts{
		.left = [](const std::string& n) { return std::format("text 257 {}", n); },
		.lost = [](const std::string& n) { return std::format("text 258 {}", n); },
		.died = [](const std::string& n, int lives) { return std::format("text {} {}", lives == 0 ? 261 : lives == 1 ? 260 : 259, n); },
	};

	const auto fail = [&](int tick, int player, const char* when, const std::vector<std::string>& lines) {
		std::cout << std::format("seed {} mission {} tick {} player {} {}:\n", plan.seed, plan.mission, tick, player, when);
		for (std::size_t i = 0; i < lines.size() && i < 12; ++i) std::cout << "    " << lines[i] << '\n';
		return false;
	};
	bool spoiled = false;
	const auto same_world = [&](int tick, int player, const char* when) {
		Snapshot a = old[player]->snapshot(), b = snapshot_of(*fresh[player]);
		forget_remains(a);
		forget_remains(b);
		if (a == b) return true;
		// Where doors are closed again in a mission for several players, the
		// original writes beyond its list of doors, over the lives and the
		// treasures (docs/deviations.md). Only arenas have such doors.
		constexpr int kOverwritten = 0x01010101;
		if (a[Snapshot::lives] == kOverwritten) {
			spoiled = true;
			return false;
		}
		return fail(tick, player, when, differences(a, b));
	};

	for (int tick = 0; tick < plan.ticks; ++tick) {
		for (int i = 0; i < kPlayers; ++i) {
			Oracle& o = *old[i];
			World& w = *fresh[i];
			const int pressed = keys[i].next();
			o.enter();
			o.set_keys(pressed);
			o.exchange();
			const auto old_sent = o.take_sent();
			w.set_keys(keys_from_historical(pressed));
			exchange_play(w, wires[i], lobbies[i], texts);
			if (!same_world(tick, i, "after the exchange")) return o.leave(), spoiled;

			o.step();
			o.draw();
			auto later = o.take_sent();
			w.step();
			tell_news(w, wires[i]);
			w.begin_frame();
			w.finish_frame();
			const bool same = same_world(tick, i, "after the step");
			o.leave();
			if (!same) return spoiled;

			std::vector<Oracle::Packet> all = old_sent;
			all.insert(all.end(), later.begin(), later.end());
			if (all != wires[i].sent) {
				std::vector<std::string> lines{ std::format("{} packets | {}", all.size(), wires[i].sent.size()) };
				for (std::size_t p = 0; p < std::max(all.size(), wires[i].sent.size()); ++p) {
					const auto words = [&](const std::vector<Oracle::Packet>& v) {
						if (p >= v.size()) return std::string("-");
						std::string s = v[p].guaranteed ? "!" : "";
						for (const std::uint8_t byte : v[p].bytes) s += std::format(" {:02x}", byte);
						return s;
					};
					if (words(all) != words(wires[i].sent)) lines.push_back(words(all) + "\n      | " + words(wires[i].sent));
				}
				return fail(tick, i, "sent", lines);
			}
			packets_compared += static_cast<long>(all.size());

			// To the others, in both groups alike; some of what need not arrive is lost.
			for (const Oracle::Packet& p : all) for (int other = 0; other < kPlayers; ++other) {
				if (other == i || (!p.guaranteed && static_cast<int>(fate() % 100) < plan.lost_of_100)) continue;
				old[other]->enter();
				old[other]->deliver(i, p.bytes);
				old[other]->leave();
				wires[other].inbox.push_back({ static_cast<std::uint32_t>(i + 1), p.bytes });
			}
			wires[i].sent.clear();
			++ticks_compared;
		}
	}
	return true;
}

} // namespace

int main(int argc, char** argv)
{
	int seeds = 20, first_seed = 1;
	Plan plan;
	bool missions = false;
	for (int i = 1; i < argc; ++i) {
		const auto is = [&](const char* option) { return std::strcmp(argv[i], option) == 0; };
		if (is("--missions")) missions = true;
		else if (is("--same-team")) plan.same_team = true;
		else if (i + 1 < argc && is("--seeds")) seeds = std::atoi(argv[++i]);
		else if (i + 1 < argc && is("--first-seed")) first_seed = std::atoi(argv[++i]);
		else if (i + 1 < argc && is("--ticks")) plan.ticks = std::atoi(argv[++i]);
		else if (i + 1 < argc && is("--players")) plan.players = std::clamp(std::atoi(argv[++i]), 2, kMostPlayers);
		else if (i + 1 < argc && is("--lost")) plan.lost_of_100 = std::atoi(argv[++i]);
	}
	long ticks = 0, packets = 0;
	int runs = 0, failures = 0;
	for (int s = first_seed; s < first_seed + seeds; ++s) {
		for (int mission = missions ? kFirstMission : 0; mission <= (missions ? kLastMission : 0); ++mission) {
			plan.seed = static_cast<unsigned>(s);
			plan.mission = mission;
			++runs;
			if (!run(plan, ticks, packets)) ++failures;
		}
	}
	std::cout << std::format("{} runs, {} ticks and {} packets compared, {} failures\n", runs, ticks, packets, failures);
	return failures == 0 ? 0 : 1;
}
