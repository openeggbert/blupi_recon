#include "sim/cheats.h"

#include "entity/systems.h"
#include "player/step.h"
#include "sim/progress.h"
#include "sim/world.h"

namespace blupi {
namespace {

using enum EntityKind;

void put_into(World& w, Mode m)
{
	Player& b = w.player;
	b.mode = m;
	b.airborne = b.in_wind = false;
	w.stop_engines();
	if (drives(m)) {
		if (b.has(Power::Cloud) || b.has(Power::Invisible)) b.power = Power::None;
		w.play(Sound::JeepLow, b.position, true);
	} else if (flies(m)) {
		w.play(Sound::HelicopterStart, b.position);
		w.play(Sound::HelicopterLow, b.position, true);
	}
}

void swallow(World& w, Action a, Sound s)
{
	Player& b = w.player;
	b.start(a);
	if (rides(b.mode)) b.mode = Mode::OnFoot;
	b.power = Power::None;
	if (a != Action::EatLollipop) b.bumped_head = false;
	b.in_control = false;
	w.play(s, b.position);
}

void kill_enemies(World& w)
{
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		Entity& e = w.entities[slot];
		if (!one_of(e.kind, FloorBomb, CeilingBomb, HomingBombAsleep, HomingBombAwake, Bulldozer, MovingBomb, Fish, Bird, Wasp, SlimeCreature, HelicopterEnemy, TankEnemy))
			continue;
		w.shake(Shake::Blast);
		e.kind = Explosion;
		e.clip_time = 0;
		e.stay_at(e.position - Point{ 34, 34 });
		animate(w, slot);
		w.play(Sound::Explosion, w.entities[slot].position);
	}
}

void take_all_treasures(World& w)
{
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		if (w.entities[slot].kind != Treasure) continue;
		w.entities[slot].remove();
		++w.progress.treasures;
		open_treasure_doors(w);
		w.play(Sound::Treasure, w.entities[slot].position);
	}
}

void go_to_goal(World& w)
{
	Player& b = w.player;
	for (const Entity& e : w.entities) {
		if (!one_of(e.kind, Goal, GoldenKey)) continue;
		b.position = e.position;
		if (w.progress.treasures >= w.progress.total_treasures) {
			if (e.kind == GoldenKey) w.progress.found_golden_key = true;
			w.stop_engines();
			w.play(Sound::GoalReached, e.position);
			b.start(Action::Win);
			b.in_control = b.airborne = b.in_wind = false;
			b.in_front = true;
			b.mode = Mode::OnFoot;
			b.power = Power::None;
			b.inverted = false;
		} else {
			w.play(Sound::GoalLocked, e.position);
		}
		w.progress.goal_pause = 50;
	}
}

} // namespace

void apply_cheat(World& w, Cheat c)
{
	Player& b = w.player;
	switch (c) {
	case Cheat::KillEnemies: kill_enemies(w); break;
	case Cheat::Skateboard: put_into(w, Mode::Skateboard); break;
	case Cheat::Helicopter: put_into(w, Mode::Helicopter); break;
	case Cheat::Hovercraft: put_into(w, Mode::Hovercraft); break;
	case Cheat::Jeep: put_into(w, Mode::Jeep); break;
	case Cheat::Tank: put_into(w, Mode::Tank); break;
	case Cheat::AllTreasures: take_all_treasures(w); break;
	case Cheat::GoToGoal: go_to_goal(w); break;
	case Cheat::Shield:
		w.play(Sound::ShieldStart, b.position);
		b.power = Power::Shield;
		b.power_time = 100;
		b.trail_position = b.position;
		w.power_gauge.visible = true;
		break;
	case Cheat::Lollipop: swallow(w, Action::EatLollipop, Sound::Lollipop); break;
	case Cheat::Charge: swallow(w, Action::Charge, Sound::Charge); break;
	case Cheat::Invisibility: swallow(w, Action::Drink, Sound::Drink); break;
	case Cheat::Bombs:
		b.bombs = 10;
		w.play(Sound::TakeBomb, b.position);
		break;
	case Cheat::Dynamite:
		b.dynamite = 1;
		w.play(Sound::TakeBomb, b.position);
		break;
	case Cheat::GlueAmmo: b.glue_ammo = 10; break;
	case Cheat::DoorKeys: b.door_keys = 7; break;
	}
	if (b.power == Power::None) w.power_gauge.visible = false;
	if (!flies(b.mode)) {
		w.stop(Sound::HelicopterHigh);
		w.stop(Sound::HelicopterLow);
	}
	if (!drives(b.mode)) {
		w.stop(Sound::JeepHigh);
		w.stop(Sound::JeepLow);
	}
}

} // namespace blupi
