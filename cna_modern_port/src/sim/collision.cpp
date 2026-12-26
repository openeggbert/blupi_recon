#include "sim/collision.h"

#include "sim/tile_rules.h"
#include "sim/world.h"

#include <cstdlib>

namespace blupi {
namespace {

constexpr int kQuarter = 16;

// Is this tile solid for Blupi's present way of moving?
bool solid_now(const World& w, int t)
{
	if (t < 0 || t >= w.data.tile_count()) return false;
	if (t == tile::kInvisible && flies(w.player.mode)) return false;
	return t != tile::kVanishingBlock || !vanished(w);
}

bool hits_tiles(World& w, const Rect& r)
{
	if (r.width() <= 0 || r.height() <= 0) return false;
	for (int row = r.top / kQuarter; row <= (r.bottom - 1) / kQuarter; ++row) {
		for (int column = r.left / kQuarter; column <= (r.right - 1) / kQuarter; ++column) {
			const Point cell{ column / 4, row / 4 };
			if (!on_map(cell)) continue;
			const int t = w.tiles.front(cell);
			if (!solid_now(w, t) || !w.data.solid(t, column % 4, row % 4)) continue;
			w.blocking_tile = t;
			return true;
		}
	}
	return false;
}

} // namespace

bool blocked(World& w, const Rect& body, bool crates_count)
{
	w.blocking_tile = tile::kNone;
	if (body.left < 0 || body.top < 0) return true;
	if (body.right > (w.mission.size.x == 0 ? kViewWidth : kMapPixels)) return true;
	// Walking Blupi may fall out of the world; the others stay in it.
	const Mode m = w.player.mode;
	if ((flies(m) || transformed(m) || in_water(m)) && body.bottom > (w.mission.size.y == 0 ? kViewHeight : kMapPixels)) return true;

	if (hits_tiles(w, body)) return true;
	if (!crates_count) return false;
	for (int slot : w.crates) {
		const Entity& crate = w.entities[slot];
		if (!Rect::at(crate.position, kCell, kCell).overlaps(body)) continue;
		w.blocking_tile = crate.sprite;
		return true;
	}
	return false;
}

bool sweep(World& w, const Rect& body, Point start, Point& end)
{
	const Point way = end - start;
	const int steps = std::max(std::abs(way.x), std::abs(way.y));
	if (steps == 0) return true;
	Point reached = start;
	for (int i = 0; i <= steps; ++i) {
		const Point moved{ way.x * i / steps, way.y * i / steps };
		if (blocked(w, body.moved(moved.x, moved.y))) {
			end = reached;
			return false;
		}
		reached = start + moved;
	}
	return true;
}

} // namespace blupi
