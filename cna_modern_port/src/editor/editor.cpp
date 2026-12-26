#include "editor/editor.h"

#include "editor/borders.h"
#include "sim/world.h"

#include <cstdlib>

namespace blupi {
namespace {

Entity& put(World& w, int slot, EntityKind kind, Atlas atlas, int sprite, Point place)
{
	Entity& e = w.entities[slot];
	e.kind = kind;
	e.atlas = atlas;
	e.sprite = static_cast<std::int16_t>(sprite);
	e.stay_at(place);
	e.advance_ticks = e.return_ticks = 1;
	e.leg = Leg::WaitAtStart;
	return e;
}

} // namespace

Editor::Editor(const EditorData& data) : data_(data) {}

void Editor::choose(int group, int tool)
{
	group_ = group;
	tool_ = tool;
	unfinished_ = kNobody;
	const ToolGroup& g = data_.groups[static_cast<std::size_t>(group)];
	if (g.first_lift_look != kNobody) lift_look_ = g.first_lift_look + tool;
}

std::optional<Point> Editor::cell_at(const World& w, Point p) const
{
	if (p.x < seen_from || p.x >= seen_to || p.y < 0 || p.y >= kViewHeight) return {};
	// A larger brush is centred on the mouse.
	const int shift = kCell / 2 - tool().brush * kCell / 2;
	const Point cell = cell_of(w.camera.position + p + Point{ shift, shift });
	return on_map(cell) ? std::optional(cell) : std::nullopt;
}

void Editor::use(World& w, Point view_position, Click click)
{
	const auto cell = cell_at(w, view_position);
	if (cell) std::visit([&](const auto& t) { apply(w, *cell, click, t); }, tool().kind);
	if (!std::holds_alternative<PathTool>(tool().kind)) unfinished_ = kNobody;
}

void Editor::erase(World& w, Point view_position)
{
	unfinished_ = kNobody;
	if (const auto cell = cell_at(w, view_position)) apply(w, *cell, {}, EraserTool{});
}

void Editor::apply(World& w, Point cell, Click, const EraserTool&)
{
	w.tiles.set_front(cell, tile::kNone);
	adapt_borders(w, data_.borders, cell);
	w.tiles.set_back(cell, tile::kNone);
	w.entities.remove_in_cell(cell);
}

void Editor::apply(World& w, Point cell, Click click, const TileTool& tool)
{
	std::size_t& variant = tile_variants_[&tool];
	const int count = static_cast<int>(tool.variants.size());
	const int there = tool.on_background ? w.tiles.back(cell) : w.tiles.front(cell);
	const bool same = there == tool.variants[variant] || (tool.variants[variant] == tool.variants.front() && tool.same_as_first.contains(there));
	int placed;
	if (tool.pick == TileTool::Pick::AlwaysRandom || (tool.pick == TileTool::Pick::RandomWithControl && click.control)) {
		placed = tool.variants[static_cast<std::size_t>(w.random.below(count))];
	} else {
		if (same && click.first && !click.control) variant = (variant + 1) % tool.variants.size();
		placed = tool.variants[variant];
	}
	if (tool.on_background) w.tiles.set_back(cell, placed);
	else w.tiles.set_front(cell, placed);
	if (tool.joins) adapt_borders(w, data_.borders, cell);
}

std::size_t Editor::choose_variant(const World& w, Point place, EntityKind removed_kind, Click click, const ObjectTool& tool)
{
	const auto& variants = tool.variants;
	const auto after = [&](auto&& matches, std::size_t otherwise) {
		const auto it = std::ranges::find_if(variants, matches);
		return it == variants.end() ? otherwise : static_cast<std::size_t>(it - variants.begin() + 1) % variants.size();
	};
	const auto same_kind = [&](EntityKind k) { return [k](const ObjectTool::Variant& v) { return v.kind == k; }; };
	if (tool.next == ObjectTool::Next::Always1st) return 0;
	if (tool.next == ObjectTool::Next::AfterKindInCell) return after(same_kind(removed_kind), 0);

	std::size_t& remembered = object_variants_[tool.counter];
	if (const int there = w.entities.find_any(place); there != kNobody) {
		const Entity& e = w.entities[there];
		if (tool.next == ObjectTool::Next::AfterThingThere) {
			if (click.first) remembered = after(same_kind(e.kind), remembered);
		} else {
			remembered = after([&](const ObjectTool::Variant& v) { return v.sprite == e.sprite; }, remembered + 1);
		}
	}
	if (remembered >= variants.size()) remembered = 0;
	return remembered;
}

void Editor::apply(World& w, Point cell, Click click, const ObjectTool& tool)
{
	if (!click.first && !tool.dragged) return;
	const Point place = corner_of(cell) + tool.offset;
	// What is there decides about the next variant, then it goes away.
	const bool by_place = tool.next == ObjectTool::Next::AfterThingThere || tool.next == ObjectTool::Next::AfterLookThere;
	std::size_t variant = by_place ? choose_variant(w, place, EntityKind::None, click, tool) : 0;
	const EntityKind removed = w.entities.remove_in_cell(cell);
	if (!by_place) variant = choose_variant(w, place, removed, click, tool);
	for (Entity& e : w.entities)
		if (std::ranges::find(tool.replaces, e.kind) != tool.replaces.end()) e.remove();

	const int slot = w.entities.allocate();
	if (slot == kNobody) return;
	const ObjectTool::Variant& v = tool.variants[variant];
	put(w, slot, v.kind, v.atlas, v.sprite, place);
	if (tool.joins) adapt_borders(w, data_.borders, cell);
}

void Editor::finish_way(World& w, Point corner)
{
	Entity& e = w.entities[unfinished_];
	e.end = corner;
	const Point way = e.end - e.start;
	const int cells = std::max(std::abs(way.x), std::abs(way.y)) / kCell;
	e.advance_ticks = static_cast<std::int16_t>(e.advance_ticks * cells);
	e.return_ticks = static_cast<std::int16_t>(e.return_ticks * cells);
	for (Entity& other : w.entities) other.rewind();        // All start together again.
	unfinished_ = kNobody;
}

void Editor::apply(World& w, Point cell, Click click, const PathTool& tool)
{
	if (!click.first) return;
	const Point corner = corner_of(cell);
	const auto look = [&] { return lift_looks()[lift_variant_]; };
	if (unfinished_ != kNobody) {
		Entity& e = w.entities[unfinished_];
		if (e.start != corner) {
			finish_way(w, corner);
			return;
		}
		if (one_of(e.kind, EntityKind::HelicopterEnemy, EntityKind::TankEnemy)) e.atlas = e.atlas == Atlas::Blupi4 ? Atlas::Blupi2 : static_cast<Atlas>(static_cast<int>(e.atlas) + 1);
		if (++lift_variant_ >= lift_looks().size()) lift_variant_ = 0;
		e.sprite = static_cast<std::int16_t>(look());
		return;
	}

	const EntityKind removed = w.entities.remove_in_cell(cell);
	const int slot = w.entities.allocate();
	if (slot == kNobody) return;
	EntityKind kind = tool.kind;
	if (tool.after_click_on_itself != EntityKind::None && removed != EntityKind::None) kind = removed == tool.kind ? tool.after_click_on_itself : removed;
	if (tool.sprite == kNoSprite && lift_variant_ >= lift_looks().size()) lift_variant_ = 0;
	Entity& e = put(w, slot, kind, tool.atlas, tool.sprite != kNoSprite ? tool.sprite : look(), corner);
	e.advance_ticks = static_cast<std::int16_t>(tool.advance_per_cell);
	e.return_ticks = static_cast<std::int16_t>(tool.return_per_cell);
	e.wait_at_start = e.wait_at_end = static_cast<std::int16_t>(tool.wait);
	unfinished_ = slot;
}

void Editor::apply(World& w, Point cell, Click click, const StartTool& tool)
{
	if (!click.first) return;
	const bool together = click.control || !(separate_starts || w.data.rules.starts_always_apart);
	auto& starts = w.mission.starts;
	StartPlace& start = starts[together ? 0 : static_cast<std::size_t>(tool.team)];
	const Point place = corner_of(cell) + Point{ 2, kStandOffset };
	if (start.position == place) start.facing = start.facing == Facing::Left ? Facing::Right : Facing::Left;
	else start.position = place;
	if (together) starts.fill(starts[0]);
	adapt_borders(w, data_.borders, cell);
}

} // namespace blupi
