// Plays the same mission with the same keys in the historical and in the new
// game and compares everything after every tick.
#include "arena.h"
#include "files/mission_file.h"
#include "oracle/oracle.h"
#include "picture.h"
#include "sim/cheats.h"
#include "sim/progress.h"
#include "snapshot_of_world.h"
#include "which_game.h"

#include <cstring>
#include <format>
#include <iostream>
#include <map>
#include <random>
#include <set>

using namespace blupi;

namespace {

// Presses keys the way an impatient child does.
class KeyFuzzer {
public:
	explicit KeyFuzzer(unsigned seed) : rng_(seed) {}
	int next()
	{
		if (left_-- > 0) return keys_;
		left_ = 1 + pick(pick(4) == 0 ? 60 : 14);
		keys_ = 0;
		const int way = pick(10);
		if (way < 5) keys_ |= Oracle::Right;
		else if (way < 8) keys_ |= Oracle::Left;
		if (pick(3) == 0) keys_ |= Oracle::Jump;
		if (pick(6) == 0) keys_ |= Oracle::Up;
		if (pick(6) == 0) keys_ |= Oracle::Down;
		if (pick(8) == 0) keys_ |= Oracle::Fire;
		if (pick(12) == 0) keys_ = pick(64);
		return keys_;
	}
	int pick(int n) { return static_cast<int>(rng_() % static_cast<unsigned>(n)); }

private:
	std::mt19937 rng_;
	int left_ = 0, keys_ = 0;
};

struct Coverage {
	std::map<int, int> actions, modes, kinds;
	long ticks = 0;
	void add(const World& w)
	{
		++ticks;
		++actions[static_cast<int>(w.player.action)];
		++modes[static_cast<int>(w.player.mode)];
	}
};

struct Plan {
	int mission = 0;                // 0: a random arena made from the seed.
	unsigned seed = 1;
	int ticks = 3000;
	bool cheats = false;
	bool saves = false;             // Exchange saved games between both now and then.
	int report_at = -1;
};

bool may_cheat(const Player& b)
{
	return b.in_control && !transformed(b.mode);
}

// Each game goes on from what the other one saved.
bool exchange_saves(Oracle& old, World& w)
{
	const std::string name = "s001-001.blp";
	const Bytes from_new = save_game(w);
	if (!old.save_game()) return false;
	const Bytes from_old = old.written(name);
	const auto fresh = std::make_unique<World>(game_data());
	if (from_old.size() != from_new.size() || !load_game(*fresh, from_old)) {
		std::cout << std::format("cannot load the old saved game ({} bytes, new {})\n", from_old.size(), from_new.size());
		return false;
	}
	// Not in the file.
	fresh->random = w.random;
	fresh->keys = w.keys;
	fresh->previous_keys = w.previous_keys;
	fresh->player.mock_pause = w.player.mock_pause;
	fresh->net.outbox = w.net.outbox;
	fresh->sounds = w.sounds;
	fresh->stage = w.stage;
	fresh->paused = w.paused;
	fresh->notices = w.notices;
	fresh->notice_time = w.notice_time;
	old.provide(name, from_new);
	if (!old.load_game()) {
		std::cout << "the old game cannot load the new saved game\n";
		return false;
	}
	w.~World();
	new (&w) World(*fresh);
	return true;
}

bool run(const Plan& plan, Coverage& coverage)
{
	const bool arena = plan.mission == 0;
	const int mission = arena ? 1 : plan.mission;
	const unsigned seed = plan.seed;
	Oracle old;
	old.set_folder(missions_folder().string());
	const std::string name = arena ? "u001-001.blp" : std::format("world{:03}.blp", mission);
	if (arena) old.provide(name, random_arena(seed, game_data()));
	if (!old.start(mission, arena, Oracle::Phase::Play)) return true;     // No such mission.

	const auto world = std::make_unique<World>(game_data());
	World& w = *world;
	load_mission(w, old.written(name));
	adapt_doors(w, arena, mission);
	w.prepare_play(false);
	w.change_stage(Stage::Play);
	w.random.seed(1);
	w.time = 0;

	KeyFuzzer keys(seed);
	Point before;
	const auto check = [&](int tick, const char* when) {
		Snapshot a = old.snapshot(), b = snapshot_of(w);
		forget_remains(a);
		forget_remains(b);
		const auto diff = differences(a, b);
		if (diff.empty()) return true;
		std::cout << std::format("mission {} seed {} tick {} {}: {} differences\n", mission, seed, tick, when, diff.size());
		for (std::size_t i = 0; i < diff.size() && i < 12; ++i) std::cout << "    " << diff[i] << '\n';
		std::cout << std::format("  Blupi: action {} time {} mode {} at {},{} was {},{} tile {} below {} control {} keys {}\n", b[Snapshot::action], b[Snapshot::phase_of_action],
			static_cast<int>(w.player.mode), b[Snapshot::x], b[Snapshot::y], before.x, before.y, w.tiles.front_at(w.player.position + Point{ 30, 0 }), w.tiles.front_at(w.player.position + Point{ 30, 60 }),
			b[Snapshot::focus], b[Snapshot::keys]);
		const auto list = [&](const Snapshot& s, const char* title) {
			std::cout << "  " << title << " near him:";
			for (std::size_t i = 0; i < s.entities.size(); ++i) {
				const auto& e = s.entities[i];
				if (e[0] != 0 && std::abs(e[Snapshot::X] - b[Snapshot::x]) < 100 && std::abs(e[Snapshot::Y] - b[Snapshot::y]) < 100)
					std::cout << std::format(" [{}] kind {} at {},{} leg {} time {} clip {} sprite {};", i, e[0], e[Snapshot::X], e[Snapshot::Y], e[Snapshot::Leg], e[Snapshot::LegTime], e[Snapshot::ClipTime], e[Snapshot::Sprite]);
			}
			std::cout << '\n';
		};
		list(a, "old");
		list(b, "new");
		return false;
	};
	if (!check(0, "at start")) return false;
	for (int tick = 1; tick <= plan.ticks; ++tick) {
		before = w.player.position;
		const int k = keys.next();
		old.set_keys(k);
		w.set_keys(keys_from_historical(k));
		if (plan.cheats && keys.pick(150) == 0 && may_cheat(w.player)) {
			static constexpr int kCheats[] = { 2, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 22, 23, 24, 10 };
			const int c = kCheats[keys.pick(std::size(kCheats))];
			if (c >= 22 && !w.data.rules.second_game) continue;     // The first game does not know them.
			old.cheat(c);
			apply_cheat(w, static_cast<Cheat>(c));
			if (!check(tick, "after a cheat")) return false;
		}
		if (plan.saves && keys.pick(200) == 0) {
			if (!exchange_saves(old, w)) return false;
			if (!check(tick, "after exchanging saved games")) return false;
		}
		old.step();
		w.step();
		coverage.add(w);
		if (tick == plan.report_at) std::cout << std::format("tick {} keys {} action {} at {},{}\n", tick, k, static_cast<int>(w.player.action), w.player.position.x, w.player.position.y);
		// There the original wrote beyond its list of doors.
		if (mission >= w.data.rules.doors && w.progress.outcome != 0) break;
		if (!check(tick, "after the step")) return false;
		if (const auto diff = draw_and_compare(old, w); !diff.empty()) {
			std::cout << std::format("mission {} seed {} tick {}: another picture (action {}, power {}, stage {})\n", mission, seed, tick, static_cast<int>(w.player.action), static_cast<int>(w.player.power), static_cast<int>(w.stage));
			for (const std::string& line : diff) std::cout << "    " << line << '\n';
			return false;
		}
		if (!check(tick, "after the picture")) return false;
		if (w.progress.outcome != 0) break;
	}
	return true;
}

} // namespace

int main(int argc, char** argv)
{
	int only = -1, ticks = 3000, seeds = 3, first_seed = 1, report = -1, arenas = 0;
	bool verbose = false, cheats = false, saves = false;
	for (int i = 1; i < argc; ++i) {
		const auto number = [&](const char* name, int& v) { if (i + 1 < argc && std::strcmp(argv[i], name) == 0) { v = std::atoi(argv[++i]); return true; } return false; };
		if (number("--mission", only) || number("--ticks", ticks) || number("--seeds", seeds) || number("--first-seed", first_seed) || number("--report", report) || number("--arenas", arenas)) continue;
		if (std::strcmp(argv[i], "--verbose") == 0) verbose = true;
		if (std::strcmp(argv[i], "--cheats") == 0) cheats = true;
		if (std::strcmp(argv[i], "--saves") == 0) saves = true;
	}
	Coverage coverage;
	int failures = 0, runs = 0;
	for (int i = 0; i < arenas; ++i) {
		++runs;
		if (!run({ 0, static_cast<unsigned>(first_seed + i), ticks, cheats, saves, report }, coverage)) ++failures;
	}
	for (int mission = 1; mission <= 312 && arenas == 0; ++mission) {
		if (only != -1 && mission != only) continue;
		for (int seed = first_seed; seed < first_seed + seeds; ++seed) {
			++runs;
			if (!run({ mission, static_cast<unsigned>(seed), ticks, cheats, saves, report }, coverage)) { ++failures; break; }
		}
	}
	if (verbose) {
		for (const auto& [a, n] : coverage.actions) std::cout << std::format("action {}: {}\n", a, n);
		for (const auto& [m, n] : coverage.modes) std::cout << std::format("mode {}: {}\n", m, n);
	}
	std::cout << std::format("{} runs, {} ticks compared, {} failures\n", runs, coverage.ticks, failures);
	return failures == 0 ? 0 : 1;
}
