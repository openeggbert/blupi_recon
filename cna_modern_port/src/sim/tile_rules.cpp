#include "sim/tile_rules.h"

#include "player/body.h"
#include "sim/collision.h"
#include "sim/world.h"

#include <algorithm>

namespace blupi {
namespace {

constexpr int kHalf = kPlayerSize / 2;

int tile_at(const World& w, Point p) { return inside_world(p) ? w.tiles.front_at(p) : tile::kNone; }

// The tile at the middle of the top edge.
int tile_at_head(const World& w, Point p) { return tile_at(w, { p.x + kHalf, p.y }); }
int tile_below_feet(const World& w, Point p) { return tile_at(w, { p.x + kHalf, p.y + kPlayerSize }); }

bool centred(Point p, int margin)
{
	const int x = (p.x + kHalf) % kCell;
	return x >= margin && x <= kCell - margin;
}

} // namespace

bool vanished(const World& w) { return w.time / 4 % 20 >= 18; }

bool passable(const World& w, int t)
{
	return (t == tile::kVanishingBlock && vanished(w)) || w.data.passable(t);
}

bool full_block(const World& w, int t)
{
	if (t == tile::kVanishingBlock && !vanished(w)) return true;
	return w.data.full_block(t);
}

Bar bar_at(World& w, Point p)
{
	const Point hands{ p.x + kHalf, p.y + 22 };
	if (hands.y % kCell > 44) return Bar::None;
	const int t = tile_at(w, hands);
	if (t != tile::kBar && t != tile::kBarAlone) return Bar::None;
	if (hands.y >= kMapPixels - kCell) return Bar::Hang;
	const Point cell = cell_of(hands);
	if (!passable(w, w.tiles.front({ cell.x, cell.y + 1 }))) return Bar::FloorBelow;
	return blocked(w, feet(w, p, -2, -1)) ? Bar::FloorBelow : Bar::Hang;
}

bool in_lava(const World& w, Point p) { return tile_at_head(w, p) == tile::kLava; }

bool in_slime_trap(const World& w, Point p) { return centred(p, 15) && tile_below_feet(w, p) == tile::kSlimeTrap; }

bool under_slime_drip(const World& w, Point p, bool even_idle)
{
	if (!centred(p, 15)) return false;
	const int t = tile_at_head(w, p);
	return t == tile::kSlimeDrip || (even_idle && t == tile::kSlimeDripIdle);
}

bool in_saw(const World& w, Point p) { return centred(p, 4) && tile_at_head(w, p) == tile::kSaw; }

bool under_crusher(const World& w, Point p) { return w.time / 3 % 10 <= 2 && tile_at_head(w, p) == tile::kCrusher; }

bool under_lightning(const World& w, Point p) { return tile_at_head(w, p) == tile::kLightning; }

bool on_spring(const World& w, Point p) { return tile_below_feet(w, p) == tile::kSpring; }

bool on_vanishing_block(const World& w, Point p) { return tile_below_feet(w, p) == tile::kVanishingBlock; }

std::optional<Point> switch_at(const World& w, Point p)
{
	if (p.x % kCell > 6) return {};
	const int t = tile_at_head(w, p);
	if (t != tile::kSwitchOff && t != tile::kSwitchOn) return {};
	return cell_of({ p.x + kHalf, p.y });
}

std::optional<Point> bridge_at(const World& w, Point p)
{
	if (tile_below_feet(w, p) == tile::kBridge) return cell_of({ p.x + kHalf, p.y + kPlayerSize });
	if (tile_at_head(w, p) == tile::kBridge) return cell_of({ p.x + kHalf, p.y });
	return {};
}

std::optional<Point> locked_door_at(const World& w, Point p)
{
	Point probe{ p.x + kHalf, p.y };
	for (int i = 0; i < 2; ++i) {
		if (tile::within(tile_at(w, probe), tile::kRedDoor, tile::kBlueDoor)) return cell_of(probe);
		probe.x += w.player.faces_left() ? -kPlayerSize : kPlayerSize;
	}
	return {};
}

int teleporter_at(const World& w, Point p)
{
	if (p.x % kCell > 6) return tile::kNone;
	const int t = tile_at(w, { p.x + kHalf, p.y - kPlayerSize });
	return tile::within(t, tile::kFirstTeleporter, tile::kLastTeleporter) ? t : tile::kNone;
}

std::optional<Point> teleporter_exit(const World& w, Point p)
{
	const int wanted = teleporter_at(w, p);
	if (wanted == tile::kNone) return {};
	const auto near = [](int a, int b) { return a >= b - 40 && a <= b + 40; };
	for (int x = 0; x < kMapSize; ++x) {
		for (int y = 0; y < kMapSize; ++y) {
			if (w.tiles.front({ x, y }) != wanted) continue;
			const Point exit{ x * kCell, y * kCell + kPlayerSize };
			if (!near(exit.x, p.x) || !near(exit.y, p.y)) return exit;
		}
	}
	return {};
}

int portal_at(const World& w, Point p)
{
	struct Range { int first, last, number; };
	static constexpr Range kPortals[] = {
		{ 158, 165, 1 }, { 166, 173, 1 }, { 309, 309, 9 }, { 310, 310, 9 }, { 411, 415, 10 }, { 416, 420, 10 }, { 174, 181, 1 },
	};
	const int t = tile_at(w, { p.x + kHalf, p.y + kHalf });
	if (t == tile::kFinalWorldPortal) return w.data.rules.last_mission;
	for (const Range& r : kPortals)
		if (tile::within(t, r.first, r.last)) return t - r.first + r.number;
	return -1;
}

bool at_water_surface(const World& w, Point p)
{
	if (p.y % kCell < kCell - kSurfaceDepth) return false;
	const int x = (p.x + kHalf) / kCell;
	return w.tiles.front({ x, p.y / kCell }) != tile::kWaterSurface
		&& w.tiles.front({ x, (p.y + kSurfaceDepth) / kCell }) == tile::kWaterSurface;
}

bool under_water(const World& w, Point p)
{
	const int t = w.tiles.front_at({ p.x + kHalf, p.y });
	return t == tile::kWater || t == tile::kWaterSurface;
}

bool out_of_water(const World& w, Point p)
{
	const int t = w.tiles.front_at({ p.x + kHalf, p.y + kHalf });
	return t != tile::kWater && t != tile::kWaterSurface && passable(w, t);
}

bool lightning_near(const World& w, Point cell)
{
	const Point d = w.player.position - corner_of(cell);
	return d.x >= -80 && d.x <= 80 && d.y >= -500 && d.y <= 500;
}

bool lightning_strikes(const World& w, Point cell)
{
	if (w.building()) return w.time % 2 == 0;
	return lightning_near(w, cell) && std::ranges::contains(w.data.lightning_strikes, w.time % 100);
}

void thunder(World& w, Point cell)
{
	if (w.building() || !lightning_near(w, cell) || w.time % 100 >= 70) return;
	if (cell.y > 0 && w.tiles.front({ cell.x, cell.y - 1 }) == tile::kLightningSource) w.play(Sound::Lightning, corner_of(cell));
}

void flip_switch(World& w, Point cell, bool on)
{
	const Point p = corner_of(cell);
	w.set_tile(p, on ? tile::kSwitchOff : tile::kSwitchOn);
	w.play(on ? Sound::SwitchOn : Sound::SwitchOff, p);
	constexpr int kReach = 20;
	for (int x = cell.x - kReach; x <= cell.x + kReach; ++x) {
		if (x < 0 || x >= kMapSize) continue;
		if (w.tiles.front({ x, cell.y }) == (on ? tile::kSawStopped : tile::kSaw))
			w.set_tile(corner_of({ x, cell.y }), on ? tile::kSaw : tile::kSawStopped);
	}
}

bool break_fan(World& w, Point p)
{
	struct Fan { int tile, wind; Point direction; };
	static constexpr Fan kFans[] = {
		{ tile::kFanLeft, tile::kWindLeft, { -kCell, 0 } }, { tile::kFanRight, tile::kWindRight, { kCell, 0 } },
		{ tile::kFanUp, tile::kWindUp, { 0, -kCell } }, { tile::kFanDown, tile::kWindDown, { 0, kCell } },
	};
	Point at{ p.x + kHalf, p.y + kHalf };
	const int t = tile_at(w, at);
	const auto fan = std::ranges::find(kFans, t, &Fan::tile);
	if (fan == std::end(kFans)) return false;

	// Only the side of the cell with the propeller counts.
	const int x = at.x % kCell, y = at.y % kCell;
	const bool touched = (t == tile::kFanLeft && x <= 16) || (t == tile::kFanRight && x >= 48)
		|| (t == tile::kFanUp && y <= 32) || (t == tile::kFanDown && y >= 48);
	if (!touched) return false;

	w.set_tile(at, tile::kNone);
	do {
		at += fan->direction;
		if (w.tiles.front_at(at) != fan->wind) break;
		w.set_tile(at, tile::kNone);
	} while (inside_world(at));
	return true;
}

Sound surface_sound(const World& w, Sound s, int t)
{
	using tile::within;
	if (!w.data.rules.surface_sounds) return s;
	struct Material { bool here; Sound land, hit; };
	const Material materials[] = {
		{ within(t, 32, 34) || within(t, 41, 47) || within(t, 139, 143), Sound::LandMetal, Sound::HitMetal },
		{ within(t, 1, 28) || within(t, 78, 90) || within(t, 250, 260) || within(t, 311, 316) || within(t, 324, 329), Sound::LandWood, Sound::HitWood },
		{ within(t, 284, 303) || t == 338, Sound::LandCave, Sound::HitCave },
		{ within(t, 341, 363), Sound::LandSlime, Sound::HitSlime },
		{ within(t, 215, 234), Sound::LandPlastic, Sound::HitPlastic },
		{ within(t, 246, 249), Sound::LandCheese, Sound::HitCheese },
		{ within(t, 107, 109), Sound::LandGrass, Sound::HitGrass },
	};
	if (s != Sound::Land && s != Sound::HitCeiling) return s;
	for (const Material& m : materials)
		if (m.here) return s == Sound::Land ? m.land : m.hit;
	return s;
}

} // namespace blupi
