// The same clicks on the build screen of the historical and of the new game:
// after every one the map and all objects must be the same, and at the end the
// saved missions, byte by byte.
#include "arena.h"
#include "editor/editor.h"
#include "files/mission_file.h"
#include "oracle/oracle.h"
#include "picture.h"
#include "sim/progress.h"
#include "snapshot_of_world.h"
#include "which_game.h"

#include <cstring>
#include <format>
#include <iostream>
#include <random>
#include <set>

using namespace blupi;

namespace {

struct Mouse {
	std::mt19937 rng;
	Point position{ 320, 240 };
	int pick(int n) { return static_cast<int>(rng() % static_cast<unsigned>(n)); }
	// Mostly around the same place, so that things meet.
	void move(bool far)
	{
		if (far) position = { pick(700) - 30, pick(540) - 30 };
		else position += { (pick(3) - 1) * 64 + pick(9) - 4, (pick(3) - 1) * 64 + pick(9) - 4 };
		if (position.x < -40 || position.x > 680 || position.y < -40 || position.y > 520) position = { 320, 240 };
	}
};

// The original loses its place in the lists here (see docs/deviations.md).
bool original_is_wrong(const World& w, const Editor& editor, Point view_position, bool disguised_crates)
{
	const std::string& name = editor.tool().name;
	if (name == "wooden_case") return disguised_crates;
	if (name == "secret_wooden_case") return !disguised_crates;
	if (name != "personal_bomb") return false;
	const auto cell = editor.cell_at(w, view_position);
	if (!cell) return false;
	const int there = w.entities.find_any(corner_of(*cell) + Point{ 2, 6 });
	return there != kNobody && !is_player_bomb(w.entities[there].kind);
}

bool run(unsigned seed, int clicks, std::set<std::string>& used, long& compared)
{
	Mouse mouse{ std::mt19937(seed) };
	Oracle old;
	const std::string name = "u001-001.blp";
	old.provide(name, random_arena(seed, game_data()));
	if (!old.start(1, true, Oracle::Phase::Build)) return false;
	const auto world = std::make_unique<World>(game_data());
	World& w = *world;
	load_mission(w, old.written(name));
	adapt_doors(w, true, 1);
	w.prepare_build();
	w.change_stage(Stage::Build);
	w.random.seed(1);
	Editor editor(editor_data());
	editor.separate_starts = mouse.pick(3) == 0;
	old.set_separate_starts(editor.separate_starts);
	const bool disguised_crates = mouse.pick(2) == 0;

	int group = 0, tool = 0;
	std::string what = "start";
	const auto check = [&](int click) {
		++compared;
		Snapshot a = old.snapshot(), b = snapshot_of(w);
		forget_remains(a);
		forget_remains(b);
		// Nothing plays while building.
		for (Snapshot* s : { &a, &b }) {
			s->crates.clear();
			s->crate_stack.clear();
			(*s)[Snapshot::dir] = 0;        // Not set before the first game.
		}
		if (a == b) return true;
		std::cout << std::format("seed {} click {} ({}):\n", seed, click, what);
		const auto diff = differences(a, b);
		for (std::size_t i = 0; i < diff.size() && i < 12; ++i) std::cout << "    " << diff[i] << '\n';
		if (const auto cell = editor.cell_at(w, mouse.position)) {
			std::cout << std::format("    cell {},{} front {} back {}; there:", cell->x, cell->y, w.tiles.front(*cell), w.tiles.back(*cell));
			for (std::size_t i = 0; i < a.entities.size(); ++i) {
				const auto& e = a.entities[i];
				if (e[Snapshot::Kind] != 0 && std::abs(e[Snapshot::X] - cell->x * kCell) < 70 && std::abs(e[Snapshot::Y] - cell->y * kCell) < 70)
					std::cout << std::format(" old[{}] kind {} at {},{} sprite {};", i, e[Snapshot::Kind], e[Snapshot::X], e[Snapshot::Y], e[Snapshot::Sprite]);
			}
			std::cout << '\n';
		}
		return false;
	};
	if (!check(0)) return false;

	for (int click = 1; click <= clicks; ++click) {
		if (click == 1 || mouse.pick(6) == 0) {
			group = mouse.pick(static_cast<int>(editor.data().groups.size()));
			tool = mouse.pick(static_cast<int>(editor.data().groups[static_cast<std::size_t>(group)].tools.size()));
			editor.choose(group, tool);
			old.choose_tool(group + 1, tool);
		}
		if (mouse.pick(3) != 0) mouse.move(mouse.pick(15) == 0);
		const Point p = mouse.position;
		old.point_at(p.x, p.y);
		SceneOptions options;
		options.separate_starts = editor.separate_starts;
		if (const auto cell = editor.cell_at(w, p)) options.mark = EditorMark{ *cell, editor.tool().brush, editor.unfinished() != kNobody };
		what = std::format("{} at {},{}", editor.tool().name, p.x, p.y);
		const int action = mouse.pick(20);
		if (action == 0) {
			what += " erased";
			old.erase(p.x, p.y);
			editor.erase(w, p);
		} else if (action <= 2) {
			what = "time";
			const int keys = mouse.pick(2) == 0 ? mouse.pick(16) : 0;
			old.set_keys(keys);
			w.set_keys(keys_from_historical(keys));
			if ((keys & 15) != 0) options.mark.reset();     // It would lie elsewhere after scrolling.
			old.step();
			w.step();
			if (const auto diff = draw_and_compare(old, w, options); !diff.empty()) {
				std::cout << std::format("seed {} click {}: another picture\n", seed, click);
				for (const std::string& line : diff) std::cout << "    " << line << '\n';
				return false;
			}
		} else if (!original_is_wrong(w, editor, p, disguised_crates)) {
			const Click c{ mouse.pick(4) != 0, mouse.pick(5) == 0 };
			what += std::format(" first {} control {}", c.first, c.control);
			old.click(group + 1, tool, p.x, p.y, c.first, c.control);
			editor.use(w, p, c);
			used.insert(editor.tool().name);
		}
		if (!check(click)) return false;
	}
	old.save_mission(1);
	if (old.written(name) != save_mission(w)) {
		std::cout << std::format("seed {}: the saved missions differ\n", seed);
		return false;
	}
	return true;
}

} // namespace

int main(int argc, char** argv)
{
	int seeds = 50, first_seed = 1, clicks = 400;
	for (int i = 1; i + 1 < argc; ++i) {
		if (std::strcmp(argv[i], "--seeds") == 0) seeds = std::atoi(argv[++i]);
		else if (std::strcmp(argv[i], "--first-seed") == 0) first_seed = std::atoi(argv[++i]);
		else if (std::strcmp(argv[i], "--clicks") == 0) clicks = std::atoi(argv[++i]);
	}
	std::set<std::string> used;
	long compared = 0;
	int failures = 0;
	for (int s = first_seed; s < first_seed + seeds; ++s)
		if (!run(static_cast<unsigned>(s), clicks, used, compared)) ++failures;
	std::size_t tools = 0;
	for (const ToolGroup& g : editor_data().groups) tools += g.tools.size();
	std::cout << std::format("{} runs, {} clicks compared, {} of {} tools used, {} failures\n", seeds, compared, used.size(), tools, failures);
	return failures == 0 ? 0 : 1;
}
