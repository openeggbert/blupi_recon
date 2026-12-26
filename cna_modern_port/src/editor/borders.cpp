#include "editor/borders.h"

#include "editor/editor_data.h"
#include "sim/tile_rules.h"
#include "sim/world.h"

namespace blupi {
namespace {

struct Neighbour {
	Point step;
	Side facing;            // The side of the neighbour that touches the cell.
	int bit;
};
constexpr Neighbour kNeighbours[] = {
	{ { 0, 1 }, Side::Top, 1 }, { { 0, -1 }, Side::Bottom, 2 }, { { 1, 0 }, Side::Left, 4 }, { { -1, 0 }, Side::Right, 8 },
};

bool inside_mission(const World& w, Point cell)
{
	const int columns = w.mission.size.x != 0 ? kMapSize : 10, rows = w.mission.size.y != 0 ? kMapSize : 8;
	return cell.x >= 0 && cell.x < columns && cell.y >= 0 && cell.y < rows;
}

bool joined(const World& w, const Borders& b, Point cell, const Neighbour& n)
{
	const Point other = cell + n.step;
	if (!inside_mission(w, other)) return true;
	const int here = w.tiles.front(cell), there = w.tiles.front(other);
	for (const std::set<int>& club : b.only_each_other)
		if (club.contains(here)) return club.contains(there);
	const auto sides = b.closed.find(there);
	return sides == b.closed.end() || sides->second[static_cast<std::size_t>(n.facing)];
}

int random_look(World& w, const Borders& b, int t)
{
	const auto it = b.looks.find(t);
	return it == b.looks.end() ? t : it->second[static_cast<std::size_t>(w.random.below(static_cast<int>(it->second.size())))];
}

void adapt(World& w, const Borders& b, Point cell)
{
	if (!on_map(cell)) return;
	std::size_t neighbours = 0;
	for (const Neighbour& n : kNeighbours)
		if (joined(w, b, cell, n)) neighbours |= static_cast<std::size_t>(n.bit);

	int t = w.tiles.front(cell);
	if (const auto plain = b.plain.find(t); plain != b.plain.end() && !b.looks_stand_for_themselves) t = plain->second;
	for (const Borders::Family& family : b.families) {
		if (std::ranges::find(family, t) == family.end()) continue;
		w.tiles.set_front(cell, random_look(w, b, family[neighbours]));
		return;
	}

	for (const Borders::Covering& c : b.coverings) {
		t = w.tiles.front(cell);
		if (t != tile::kNone && !c.tiles.contains(t)) continue;
		std::size_t blocks = 0;
		for (const Neighbour& n : kNeighbours)
			if (on_map(cell + n.step) && c.around.contains(w.tiles.front(cell + n.step))) blocks |= static_cast<std::size_t>(n.bit);
		w.tiles.set_front(cell, random_look(w, b, c.family[blocks]));
	}
}

// Four cells of lightning hang below its source as far as there is room, and
// disappear with it. A new one also cuts off what hung lower.
void adapt_lightning(World& w, Point cell)
{
	constexpr int kLength = 4;
	const int source = w.tiles.front(cell);
	const auto replace_below = [&](int from, int to) {
		for (int i = 0; i < kLength; ++i) {
			++cell.y;
			if (!on_map(cell) || w.tiles.front(cell) != from) return false;
			w.tiles.set_front(cell, to);
		}
		return true;
	};
	if (source == tile::kLightningSource && !replace_below(tile::kNone, tile::kLightning)) return;
	if (source == tile::kLightningSource || source == tile::kNone) replace_below(tile::kLightning, tile::kNone);
}

} // namespace

void adapt_borders(World& w, const Borders& borders, Point cell)
{
	for (const Point step : { Point{ 0, 0 }, Point{ 1, 0 }, Point{ -1, 0 }, Point{ 0, 1 }, Point{ 0, -1 } }) adapt(w, borders, cell + step);
	const int t = w.tiles.front(cell);
	if (t != tile::kNone && !passable(w, t)) w.entities.remove_in_cell(cell);
	adapt_lightning(w, cell);
}

} // namespace blupi
