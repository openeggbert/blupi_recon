// The picture of a world: a list of what to draw. The world is only read.
#pragma once

#include "render/draw_list.h"
#include "sim/world.h"

#include <array>
#include <functional>
#include <optional>
#include <string>

namespace blupi {

// Where everything stands in this picture. Usually where the world has it;
// between two ticks somewhere on the way.
struct Placement {
	Spot camera;
	int width = kViewWidth, height = kViewHeight;       // How much of the world is seen.
	Spot player, flight;
	std::array<Spot, kTeams> others;
	std::array<Spot, kMaxEntities> entities;

	static Placement of(const World& w);
	// The picture `part` of the way from one tick to the next (0 to 1). What
	// went too far for a step, or is new, stands where it is now.
	static Placement between(const Placement& before, const Placement& now, float part);
};

// The highlighted cells of the build screen.
struct EditorMark {
	Point cell;
	int size = 1;
	bool waits_for_end = false;             // Of the way of a lift.
};

// Texts by their number in the original.
using TextSource = std::function<std::string(int)>;
namespace text_id {
inline constexpr int kBuilding = 102, kTesting = 103;
inline constexpr int kTutorialWithJoystick = 100;       // Added to the number of a hint.
}

struct SceneOptions {
	TextSource text;
	bool separate_starts = false;
	std::optional<EditorMark> mark;
	const Font* font = nullptr;             // With the letters of the language; none: that of the game.
};

// The world itself, and what is written over it.
void draw_world(DrawList& out, const World& w, const Placement& place, const SceneOptions& options);
void draw_status(DrawList& out, const World& w, const Placement& place, const SceneOptions& options);

} // namespace blupi
