#include "sim/progress.h"

#include <algorithm>
#include <optional>

namespace blupi {
namespace {

constexpr int kHall = 1;                // The mission where the worlds are chosen.

bool is_open(const World& w, int door)
{
	return w.cheats.all_doors_open || (door >= 0 && door < static_cast<int>(w.progress.doors.size()) && w.progress.doors[static_cast<std::size_t>(door)] == 0);
}

// Multiplayer missions have numbers beyond the doors.
void set_door(World& w, int door, bool closed)
{
	if (door < w.data.rules.doors) w.progress.doors[static_cast<std::size_t>(door)] = closed ? 1 : 0;
}

void slide_door_up(World& w, Point cell, int picture)
{
	w.tiles.set_front(cell, tile::kNone);
	const int slot = w.entities.allocate();
	if (slot == kNobody) return;
	Entity& e = w.entities[slot];
	e.kind = EntityKind::OpeningDoor;
	e.advance_ticks = 50;
	e.return_ticks = 1;
	e.start = corner_of(cell);
	e.end = e.start - Point{ 0, kCell };
	e.rewind();
	e.atlas = Atlas::Object;
	e.sprite = static_cast<std::int16_t>(picture);
	w.play(Sound::Door, e.start);
}

std::optional<Point> find_last(const World& w, int t)
{
	for (int y = kMapSize - 1; y >= 0; --y)
		for (int x = kMapSize - 1; x >= 0; --x)
			if (w.tiles.front({ x, y }) == t) return Point{ x, y };
	return {};
}

struct RegionDoor {
	Point cell;
	Point blupi;                        // Where Blupi comes out, on its other side.
};

// The door beside the sign of a mission in a world map.
std::optional<RegionDoor> find_region_door(const World& w, int number)
{
	constexpr int kFirstSign = 174, kLastSign = 181;
	for (int x = 0; x < kMapSize; ++x) {
		for (int y = 0; y < kMapSize; ++y) {
			const int t = w.tiles.front({ x, y });
			if (!tile::within(t, kFirstSign, kLastSign) || t - kFirstSign + 1 != number) continue;
			for (int d : { -1, -2, 1, 2 }) {
				const Point door{ x + d, y };
				if (!on_map(door) || w.tiles.front(door) != tile::kRegionDoor) continue;
				return RegionDoor{ door, { (door.x + (d < 0 ? -1 : 1)) * kCell + 2, y * kCell + kStandOffset } };
			}
		}
	}
	return {};
}

void adapt_hall(World& w)
{
	const Rules& rules = w.data.rules;
	const int golden = rules.golden_doors;
	for (int i = 0; i < rules.golden_door_count; ++i) {
		const auto door = find_last(w, tile::kTreasureRoomDoor);
		if (door && is_open(w, golden + i)) slide_door_up(w, *door, tile::kTreasureRoomDoor);
	}
	// The signs of finished worlds shine.
	for (std::int16_t& t : w.tiles.front_layer()) {
		if (tile::within(t, 158, 165) && is_open(w, t - 158 + golden + 1)) t = static_cast<std::int16_t>(t + 8);
		if (!rules.second_game) continue;
		if (t == 309 && is_open(w, golden + 9)) t = 310;
		if (tile::within(t, 410, 415) && is_open(w, t - 410 + golden + 9)) t = static_cast<std::int16_t>(t + 5);
	}
}

void adapt_world_map(World& w)
{
	for (int i = 0; i < 10; ++i) {
		const auto door = find_region_door(w, i);
		if (!door || !is_open(w, w.progress.mission + i)) continue;
		open_door(w, door->cell);
		w.mission.starts.fill({ door->blupi, door->blupi.x < door->cell.x * kCell ? Facing::Right : Facing::Left });
	}
}

} // namespace

void open_door(World& w, Point cell) { slide_door_up(w, cell, w.tiles.front(cell)); }

void open_treasure_doors(World& w)
{
	if (!w.data.rules.second_game) return;      // There were none yet.
	for (int x = 0; x < kMapSize; ++x)
		for (int y = 0; y < kMapSize; ++y)
			if (tile::within(w.tiles.front({ x, y }), tile::kFirstTreasureDoor, tile::kFirstTreasureDoor + w.progress.treasures - 1)) open_door(w, { x, y });
}

void adapt_doors(World& w, bool custom_mission, int mission)
{
	w.progress.custom_mission = custom_mission;
	w.progress.mission = mission;
	if (custom_mission) return;
	if (mission == kHall) adapt_hall(w);
	else if (mission % 10 == 0) adapt_world_map(w);
}

void finish_mission(World& w)
{
	Progress& p = w.progress;
	if (p.custom_mission) {
		p.outcome = 1;
	} else if (std::ranges::contains(w.data.rules.final_missions, p.mission)) {
		p.outcome = static_cast<int>(Outcome::GameWon);
	} else if (p.mission == kHall) {
		p.outcome = w.data.rules.last_mission;
	} else if (p.found_golden_key) {
		set_door(w, w.data.rules.golden_doors + p.mission / 10, false);
		p.outcome = kHall;
	} else {
		set_door(w, p.mission + 1, false);
		p.outcome = p.mission / 10 * 10;
	}
}

void lose_game(World& w)
{
	Progress& p = w.progress;
	p.outcome = static_cast<int>(Outcome::Lost);
	p.lives = 3;
	const int first = p.mission / 10 * 10;
	for (int i = first; i < first + 10; ++i) set_door(w, i, true);
}

} // namespace blupi
