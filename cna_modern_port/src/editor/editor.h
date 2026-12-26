// The build screen's tools: what a click with the chosen one does to the map.
#pragma once

#include "editor/editor_data.h"

#include <map>
#include <optional>
#include <string>

namespace blupi {

struct World;

struct Click {
	bool first = true;          // False while the button is held and the mouse moves.
	bool control = false;
};

class Editor {
public:
	explicit Editor(const EditorData& data = EditorData::sb2());

	void choose(int group, int tool);
	int group() const { return group_; }
	std::size_t group_count() const { return data_.groups.size(); }
	const Tool& tool() const { return data_.groups[static_cast<std::size_t>(group_)].tools[static_cast<std::size_t>(tool_)]; }
	const EditorData& data() const { return data_; }

	// Places in the view; nothing happens outside the map.
	void use(World& w, Point view_position, Click click);
	void erase(World& w, Point view_position);
	std::optional<Point> cell_at(const World& w, Point view_position) const;
	int seen_from = 0, seen_to = kViewWidth;        // What of the view's width is on the screen; a wide picture shows more.

	// The thing whose way still waits for its end, or kNobody.
	int unfinished() const { return unfinished_; }

	// Four different starting places can be set only by those who make missions
	// for several players; all others move them together.
	bool separate_starts = false;

private:
	void apply(World& w, Point cell, Click click, const EraserTool& tool);
	void apply(World& w, Point cell, Click click, const TileTool& tool);
	void apply(World& w, Point cell, Click click, const ObjectTool& tool);
	void apply(World& w, Point cell, Click click, const PathTool& tool);
	void apply(World& w, Point cell, Click click, const StartTool& tool);

	std::size_t choose_variant(const World& w, Point place, EntityKind removed_kind, Click click, const ObjectTool& tool);
	void finish_way(World& w, Point corner);
	const std::vector<int>& lift_looks() const { return data_.looks_of_lift(lift_look_); }

	const EditorData& data_;
	int group_ = 0, tool_ = 0;
	int unfinished_ = kNobody;
	int lift_look_ = 0;                             // Which list the lifts take their look from,
	std::size_t lift_variant_ = 0;                  // and the place in it.
	std::map<const TileTool*, std::size_t> tile_variants_;
	std::map<std::string, std::size_t> object_variants_;
};

} // namespace blupi
