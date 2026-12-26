// Who touches whom. The boxes are part of the feel of the game.
#include "entity/systems.h"

#include "player/body.h"
#include "sim/world.h"

namespace blupi {
namespace {

using enum EntityKind;

template <class Test>
int first_entity(const World& w, Test&& test)
{
	for (int slot = 0; slot < EntityStore::size(); ++slot)
		if (test(w.entities[slot])) return slot;
	return kNobody;
}

Rect inset(const Entity& e, int side, int top, int bottom) { return Rect::inset(e.position, kPlayerSize, side, top, side, bottom); }

constexpr bool is_only_picture(EntityKind k)
{
	return one_of(k, MagicTrail, ShieldTrail, TreasureTrail, GluedEnemy, VanishingEnemy, ElectrocutedEnemy);
}

Rect touch_box(const Entity& e, Facing facing)
{
	switch (e.kind) {
	case CeilingBomb: return Rect::inset(e.position, kPlayerSize, 16, 0, 16, kPlayerSize - 24);
	case Crate: {
		Rect r = Rect::at(e.position, kCell, kCell);
		r.left -= facing == Facing::Left ? -4 : 16;
		r.right += facing == Facing::Left ? 16 : -4;
		return r;
	}
	case Fish:
	case Bird:
	case Wasp:
	case SlimeCreature: return inset(e, 16, 16, 16);
	case GlueBall: return { e.position.x + 24, e.position.y + 10, e.position.x + kCell - 24, e.position.y + kPlayerSize - 32 };
	default: return inset(e, 16, 36, 0);
	}
}

} // namespace

Touch entity_touching_player(const World& w, Point p)
{
	const Player& b = w.player;
	const Rect box = touch_box(w, p);
	const Rect notice{ box.left - 20, box.top - 40, box.right + 20, box.bottom + 30 };
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		const Entity& e = w.entities[slot];
		if (!e.alive() || is_only_picture(e.kind)) continue;
		if (e.kind == Crate && one_of(b.action, Action::Push, Action::Pull)) continue;
		if (e.kind == CeilingBomb && b.action == Action::Crouch) continue;
		// The vehicle he has just left (or the bomb that popped his balloon) does not count until he walks away.
		const bool can_be_left = one_of(e.kind, Helicopter, Hovercraft, Jeep, Skateboard, Tank)
			|| (w.data.rules.second_game && one_of(e.kind, CeilingBomb, HomingBombAsleep, HomingBombAwake, MovingBomb));
		if (can_be_left
			&& e.position.x == b.left_vehicle_at.x && e.position.y <= b.left_vehicle_at.y && e.position.y >= b.left_vehicle_at.y - 2)
			continue;
		const Rect r = touch_box(e, b.facing);
		if (r.overlaps(box)) return { slot, true };
		if (e.kind == FloorBomb && r.overlaps(notice)) return { slot, false };
	}
	return {};
}

int charger_near(const World& w, Point p)
{
	const Rect box = Rect::inset(p, kPlayerSize, 16, 11, 16, 2);
	return first_entity(w, [&](const Entity& e) { return e.kind == Charger && inset(e, -10, 36, 0).overlaps(box); });
}

int player_bomb_touching(const World& w, Point p)
{
	if (w.building()) return kNobody;
	const Rect box = Rect::inset(p, kPlayerSize, 16, 11, 16, 2);
	return first_entity(w, [&](const Entity& e) { return is_player_bomb(e.kind) && inset(e, 16, 36, 0).overlaps(box); });
}

int target_of_ball(const World& w, Point p)
{
	if (w.building()) return kNobody;
	const Rect ball{ p.x + 20, p.y + 10, p.x + kPlayerSize - 16, p.y + 28 };
	return first_entity(w, [&](const Entity& e) {
		return one_of(e.kind, Bulldozer, Fish, Bird, Wasp, HelicopterEnemy, TankEnemy) && inset(e, 16, 16, 10).overlaps(ball);
	});
}

bool in_cloud_of_player(const World& w, Point p)
{
	if (w.building() || !w.player.has(Power::Cloud)) return false;
	const Rect cloud = Rect::inset(w.player.position, kPlayerSize, -56, -29, -56, -38);
	return Rect::inset(p, kPlayerSize, 16, 11, 16, 2).overlaps(cloud);
}

void wake_homing_bombs(World& w, Point p)
{
	if (w.player.has(Power::Invisible)) return;
	const Rect box = touch_box(w, p);
	for (Entity& e : w.entities) {
		if (e.kind != HomingBombAsleep || !Rect::inset(e.position, kPlayerSize, -100, -100, -100, -100).overlaps(box)) continue;
		e.kind = HomingBombAwake;
		w.play(Sound::BombAwake, e.position);
	}
}

Action mockery(const World& w, Point p)
{
	const Player& b = w.player;
	if (b.mock_pause > 0) return Action::None;
	if (b.airborne) {
		for (int below = 1; below <= 2; ++below) {
			const Point under{ p.x + kPlayerSize / 2, p.y + kPlayerSize / 2 + below * kCell };
			if (inside_world(under) && tile::is_one_of(w.tiles.front_at(under), tile::kLava, tile::kCrusher)) return Action::MockBack;
		}
	}
	const Rect box = Rect::inset(p, kPlayerSize, 0, 11, 0, b.airborne ? -90 : 0);
	for (const Entity& e : w.entities) {
		if (!one_of(e.kind, FloorBomb, MovingBomb, HomingBombAsleep, HomingBombAwake, Bulldozer, Bird, Wasp, SlimeCreature, GlueBall, HelicopterEnemy, TankEnemy))
			continue;
		if (!inset(e, 0, 36, 0).overlaps(box)) continue;
		if (e.kind == SlimeCreature) return Action::MockCreature;
		const bool behind = b.faces_left() ? p.x < e.position.x : p.x >= e.position.x;
		if (behind) return Action::MockBack;
		return e.kind == FloorBomb ? Action::None : Action::Mock;
	}
	return Action::None;
}

} // namespace blupi
