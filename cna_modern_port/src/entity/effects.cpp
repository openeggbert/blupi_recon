// Explosions, splashes and who is hurt by them.
#include "entity/systems.h"

#include "player/player_step.h"
#include "sim/world.h"

namespace blupi {
namespace {

constexpr bool breaks_in_blast(EntityKind k)
{
	using enum EntityKind;
	return one_of(k, FloorBomb, CeilingBomb, HomingBombAsleep, HomingBombAwake, Bulldozer, Egg, Crate, Helicopter, MovingBomb, Fish, Tomatoes, Jeep, Bird,
			   Skateboard, Shield, Lollipop, Tank, InvisibilityDrink, HelicopterEnemy, TankEnemy, GluedEnemy, Inverter, Wasp, Hovercraft, CollapsingBridge,
			   SlimeCreature)
		|| is_player_bomb(k);
}

constexpr bool breaks_in_blast(int t)
{
	return t == tile::kSaw || t == tile::kSawStopped || t == tile::kSlimeDrip || t == tile::kSlimeDripIdle;
}

} // namespace

void blast(World& w, int dynamite_slot, int dx, int dy)
{
	const Point p = w.entities[dynamite_slot].start - Point{ 34, 34 } + Point{ dx, -dy };
	w.spawn(EntityKind::Explosion, p);
	if (dx == 0 && dy == 0) {
		w.play(Sound::Explosion, p);
		w.shake(Shake::Blast);
	}

	const Point corner = cell_of(p);
	for (int row = 0; row < 2; ++row) {
		for (int column = 0; column < 2; ++column) {
			const Point cell = corner + Point{ column, row };
			if (on_map(cell) && breaks_in_blast(w.tiles.front(cell))) w.set_tile(corner_of(cell), tile::kNone);
		}
	}

	const Rect area = Rect::at(p, w.blast_width(), w.blast_width());
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		const Entity& e = w.entities[slot];
		if (!breaks_in_blast(e.kind) || !Rect::at(e.position, kPlayerSize, kPlayerSize).overlaps(area)) continue;
		if (e.kind == EntityKind::Crate) break_crates(w, slot);
		else w.destroy(e.kind, e.position);
	}

	Player& b = w.player;
	const auto within = [](int v, int from) { return v > from - 30 && v < from + 30 + kCell; };
	if (b.in_control && !b.has(Power::Shield) && !w.cheats.invincible && within(b.position.x, p.x) && within(b.position.y, p.y)) {
		kill_player(w, Action::BlownUp);
		b.airborne = true;
	}
}

void splash_glue(World& w, Point p)
{
	if (!w.data.rules.glue_splashes) {
		w.spawn(EntityKind::ExplosionAnimal, p - Point{ 34, 34 });
		w.shake_a_little();
		w.play(Sound::Explosion, p);
		return;
	}
	using enum EntityKind;
	struct Drop { EntityKind kind; Point offset; };
	static constexpr Drop kDrops[] = {
		{ GlueSplash1, { 0, 0 } }, { GlueSplash2, { 15, 20 } }, { GlueSplash2, { -20, 18 } }, { GlueSplash2, { 23, -18 } }, { GlueSplash2, { -15, -18 } },
		{ GlueSplash3, { 32, 10 } }, { GlueSplash3, { -28, 15 } },
	};
	for (const Drop& d : kDrops) w.spawn(d.kind, p + d.offset);
	w.stop_engines();
	w.play(Sound::Glue, p);
}

} // namespace blupi
