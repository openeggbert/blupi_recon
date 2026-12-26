// What the build screen offers, read from data/<game>/editor.json.
#pragma once

#include "data/game_data.h"
#include "entity/entity.h"

#include <array>
#include <map>
#include <set>
#include <string>
#include <variant>
#include <vector>

namespace blupi {

// Puts a tile. Clicking again on the same one changes it for the next look.
struct TileTool {
	enum class Pick { InTurn, RandomWithControl, AlwaysRandom };
	std::vector<int> variants;
	Pick pick = Pick::InTurn;
	std::set<int> same_as_first;            // Clicking on these also counts as on the first look.
	bool on_background = false;
	bool joins = true;                      // Its borders and the neighbours' fit together.
};

// Puts something that stays in its place.
struct ObjectTool {
	struct Variant { EntityKind kind; Atlas atlas; int sprite; };
	enum class Next {
		Always1st,
		AfterKindInCell,                    // The next variant after what was in the cell.
		AfterThingThere,                    // After the thing at exactly this place; remembered.
		AfterLookThere,                     // The same by its picture.
	};
	std::vector<Variant> variants;
	Point offset;                           // In the cell.
	Next next = Next::Always1st;
	std::string counter;                    // Tools with the same name share their memory.
	std::vector<EntityKind> replaces;       // Only one of these can be in a mission.
	bool joins = true;                      // The tiles around are fitted to it afterwards.
	bool dragged = true;                    // Also put where the mouse is dragged to, not only where it is pressed.
};

// Puts something that travels: the first click is the start of its way, the
// second one the end. A click on the start changes its look.
struct PathTool {
	EntityKind kind = EntityKind::None;
	int advance_per_cell = 1, return_per_cell = 1, wait = 0;
	Atlas atlas = Atlas::Object;
	int sprite = kNoSprite;                 // kNoSprite: looks like the ground chosen last.
	EntityKind after_click_on_itself = EntityKind::None;
};

struct StartTool { int team = 0; };
struct EraserTool {};

struct Tool {
	std::string name;
	int button = kNoSprite, tip = 0;        // Its picture and its text in the menu.
	int brush = 1;                          // Cells across the highlighted square.
	std::variant<EraserTool, TileTool, ObjectTool, PathTool, StartTool> kind;
};

struct ToolGroup {
	std::string name;
	std::vector<Tool> tools;
	int first_lift_look = kNobody;          // Lifts look like the tool chosen last in such a group.
};

enum class Side { Top, Bottom, Left, Right };

struct Borders {
	using Family = std::array<int, 16>;     // By neighbour: 1 below, 2 above, 4 right, 8 left.
	struct Covering {                       // Grows around some blocks in the free cells.
		std::set<int> around, tiles;
		Family family;
	};
	std::vector<Family> families;
	std::vector<Covering> coverings;
	std::map<int, std::vector<int>> looks;  // Equal tiles, one of them is taken at random.
	std::map<int, int> plain;               // The tile in the families for each of them.
	bool looks_stand_for_themselves = false;        // The first game looked each of them up as it is.
	std::vector<std::set<int>> only_each_other;
	std::map<int, std::array<bool, 4>> closed;      // By Side; tiles not listed are closed all around.
};

struct EditorData {
	static const EditorData& sb2();
	static const EditorData& sb1();                     // Of the first game.

	std::vector<ToolGroup> groups;
	std::map<int, std::vector<int>> lift_looks;
	std::vector<int> other_lift_looks;
	Borders borders;

	const std::vector<int>& looks_of_lift(int number) const
	{
		const auto it = lift_looks.find(number);
		return it == lift_looks.end() ? other_lift_looks : it->second;
	}

private:
	explicit EditorData(const std::string& directory);
};

} // namespace blupi
