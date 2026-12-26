#include "arena.h"

#include "files/mission_file.h"

#include <memory>
#include <random>

using namespace blupi;

namespace {

struct Builder {
	World& w;
	std::mt19937 rng;

	int below(int n) { return static_cast<int>(rng() % static_cast<unsigned>(n)); }
	int between(int a, int b) { return a + below(b - a + 1); }
	bool chance(int percent) { return below(100) < percent; }
	template <std::size_t N> int any(const int (&values)[N]) { return values[below(static_cast<int>(N))]; }

	static constexpr int kLeft = 36, kRight = 64, kTop = 40, kBottom = 62;

	int solid_tile() { return any({ 1, 5, 10, 20, 32, 41, 45, 78, 84, 107, 139, 215, 220, 230, 246, 250, 255, 284, 290, 324, 324, 341, 350, 364, 364, 214 }); }
	int danger_tile() { return any({ 68, 211, 211, 317, 317, 373, 404, 410, 378, 379, 384, 385, 330, 331, 332, 333, 334, 335, 336, 421, 422, 138, 138, 202, 138, 138 }); }

	bool first_game() const { return !w.data.rules.second_game; }
	// The first game has fewer tiles and fewer kinds of things.
	int known(int t) const { return t < w.data.tile_count() ? t : 1; }
	static bool in_first_game(EntityKind k)
	{
		using enum EntityKind;
		return one_of(k, Lift, FloorBomb, CeilingBomb, Bulldozer, Treasure, Egg, Crate, Helicopter, MovingBomb, Fish, Jeep, Bird, Skateboard, Shield, Lollipop, Tank,
			GlueAmmo, InvisibilityDrink, Charger, HelicopterEnemy, TankEnemy, PlayerBomb1, PlayerBomb2, Goal);
	}

	void column_of_wind(int x, int y, int fan, int wind, Point d)
	{
		w.tiles.set_front({ x, y }, fan);
		for (int i = 1; i < 6; ++i) w.tiles.set_front({ x + d.x * i, y + d.y * i }, wind);
	}

	void put_entity(EntityKind kind, Point cell)
	{
		const int slot = w.entities.allocate();
		if (slot == kNobody) return;
		Entity& e = w.entities[slot];
		e.kind = kind;
		e.stay_at({ cell.x * kCell + (is_lift(kind) || kind == EntityKind::Crate ? 0 : 2), cell.y * kCell + (is_lift(kind) || kind == EntityKind::Crate ? 0 : 4) });
		e.advance_ticks = static_cast<std::int16_t>(between(1, 60));
		e.return_ticks = static_cast<std::int16_t>(between(1, 60));
		e.wait_at_start = static_cast<std::int16_t>(between(0, 60));
		e.wait_at_end = static_cast<std::int16_t>(between(0, 60));
		e.leg = Leg::WaitAtStart;
		e.atlas = Atlas::Element;
		const bool walks = one_of(kind, EntityKind::Bulldozer, EntityKind::MovingBomb, EntityKind::Fish, EntityKind::Bird, EntityKind::HelicopterEnemy, EntityKind::TankEnemy,
			EntityKind::Wasp, EntityKind::SlimeCreature);
		if (walks || (is_lift(kind) && chance(60))) {
			Point d{ between(-5, 5), 0 };
			if (is_lift(kind) && chance(50)) d = { 0, between(-4, 4) };
			e.end = e.start + Point{ d.x * kCell, d.y * kCell };
			const int way = std::abs(d.x) + std::abs(d.y);
			e.advance_ticks = static_cast<std::int16_t>(std::max(1, way * between(5, 30)));
			e.return_ticks = static_cast<std::int16_t>(std::max(1, way * between(5, 30)));
		}
		if (is_lift(kind)) {
			e.atlas = Atlas::Object;
			e.sprite = static_cast<std::int16_t>(known(chance(20) ? between(311, 316) : any({ 32, 33, 34, 20 })));
		}
		if (kind == EntityKind::Crate) {
			e.atlas = Atlas::Object;
			e.sprite = 32;
		}
	}

	void build()
	{
		for (Entity& e : w.entities) e = {};
		w.tiles.clear();
		// Floors with holes, more dangerous things on and under them.
		const int theme = below(4);
		for (int y = kTop; y <= kBottom; ++y) {
			const bool floor = (y - kTop) % 4 == 3;
			for (int x = kLeft; x <= kRight; ++x) {
				if (x == kLeft || x == kRight || y == kTop || y == kBottom) w.tiles.set_front({ x, y }, 1);
				else if (floor && chance(80)) w.tiles.set_front({ x, y }, known(solid_tile()));
				else if (chance(theme == 0 ? 12 : 5)) w.tiles.set_front({ x, y }, known(danger_tile()));
				else if (chance(2)) w.tiles.set_front({ x, y }, known(solid_tile()));
			}
		}
		if (theme == 1 || chance(40)) {             // A lake
			const int left = between(kLeft + 1, kRight - 10), top = between(kTop + 3, kBottom - 6);
			const int width = between(4, 9), depth = between(2, 6);
			for (int x = left; x < left + width; ++x)
				for (int y = top; y < top + depth; ++y) w.tiles.set_front({ x, y }, y == top ? 92 : 91);
		}
		for (int i = below(4); i > 0; --i) {
			const Point c{ between(kLeft + 6, kRight - 6), between(kTop + 6, kBottom - 6) };
			switch (below(4)) {
			case 0: column_of_wind(c.x, c.y, 126, 110, { -1, 0 }); break;
			case 1: column_of_wind(c.x, c.y, 129, 114, { 1, 0 }); break;
			case 2: column_of_wind(c.x, c.y, 132, 118, { 0, -1 }); break;
			default: column_of_wind(c.x, c.y, 135, 122, { 0, 1 }); break;
			}
		}
		for (int i = below(3); i > 0; --i) {        // Lightning
			const Point c{ between(kLeft + 1, kRight - 1), between(kTop + 1, kBottom - 5) };
			if (first_game()) continue;
			w.tiles.set_front(c, 304);
			for (int d = 1; d < 5; ++d) w.tiles.set_front(c + Point{ 0, d }, 305);
		}
		if (chance(8)) w.tiles.set_front({ between(kLeft + 1, kRight - 1), between(kTop + 1, kBottom - 1) }, known(any({ 158, 174, 309, 411, 184 })));

		const Point start{ between(kLeft + 3, kRight - 3), kTop + 4 * between(1, 4) + 2 };
		using enum EntityKind;
		static constexpr EntityKind kKinds[] = {
			Lift, Lift, Lift, ConveyorRight, ConveyorLeft, FloorBomb, CeilingBomb, Bulldozer, Treasure, Treasure, Egg, Crate, Crate, Crate, Crate, Helicopter, MovingBomb, Fish, Jeep, Bird,
			Skateboard, Shield, Lollipop, Tank, GlueAmmo, InvisibilityDrink, Charger, HelicopterEnemy, TankEnemy, Inverter, Wasp, Hovercraft, RedKey, GreenKey, BlueKey, SlimeCreature,
			Dynamite, HomingBombAsleep, PlayerBomb1, PlayerBomb2, Goal, Helicopter, Hovercraft, Jeep, Tank, Skateboard,
		};
		const int count = between(15, 110);
		for (int i = 0; i < count; ++i) {
			const Point near{ start.x + between(-9, 9), start.y + between(-6, 4) };
			const EntityKind kind = kKinds[below(std::size(kKinds))];
			if (near == start || !on_map(near) || (first_game() && !in_first_game(kind))) continue;
			// Things that stand need a floor, or they are out of reach.
			Point c = near;
			if (chance(75)) c.y = kTop + (c.y - kTop) / 4 * 4 + 2;
			put_entity(kind, c);
		}
		w.tiles.set_front(start, -1);
		w.tiles.set_front(start + Point{ 0, 1 }, 1);
		w.mission.starts.fill({ corner_of(start) + Point{ 2, kStandOffset }, chance(50) ? Facing::Left : Facing::Right });
		w.mission.region = between(0, 20);
		w.mission.music = between(1, 9);
		w.mission.title = "Arena";
		w.camera.position = w.view_around(w.mission.starts[0].position);
		if (chance(10)) w.mission.size = { 0, 100 };
	}
};

} // namespace

Bytes random_arena(unsigned seed, const GameData& data)
{
	const auto w = std::make_unique<World>(data);
	Builder b{ *w, std::mt19937(seed) };
	b.build();
	return save_mission(*w);
}
