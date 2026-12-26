// Blupi and the entities he touches.
//
// After an entity was removed its slot still holds its data, or already those
// of something new that has just appeared there. Where the sound or the sparks
// come from then follows the slot: that is how the game has always sounded.
#include "player/step.h"
#include "sim/flight.h"
#include "sim/progress.h"

namespace blupi {

void PlayerStep::remove(int slot)
{
	const Entity e = w.entities[slot];
	w.destroy(e.kind, e.position);
}

void PlayerStep::meet_entities()
{
	// In the first game he also mocked while hanging on a bar.
	const bool hanging_counts = !w.data.rules.second_game && b.mode == Mode::Hanging;
	if ((one_of(b.mode, Mode::OnFoot, Mode::Swimming, Mode::Surfacing) || hanging_counts) && b.in_control) {
		if (const Action a = mockery(w, b.position); a != Action::None) {
			b.pending_gesture = a;
			b.pending_time = 0;
		}
	}
	wake_homing_bombs(w, b.position);
	const Touch t = entity_touching_player(w, b.position);
	if (t.slot != kNobody && !t.near && b.mode == Mode::OnFoot && vulnerable() && b.in_control) {
		b.pending_gesture = Action::Scared;
		b.pending_time = 0;
	}
	const bool at_goal = t.slot != kNobody && t.near && b.in_control && one_of(w.entities[t.slot].kind, EntityKind::Goal, EntityKind::GoldenKey);
	if (at_goal) {
		touch_goal(t.slot);
		return;
	}
	if (t.slot != kNobody && t.near) touch(t.slot);
	w.progress.goal_pause = 0;
}

void PlayerStep::touch(int slot)
{
	using enum EntityKind;
	const Entity e = w.entities[slot];
	const bool own_body = !out_of_body(b.mode);
	switch (e.kind) {
	case Helicopter:
	case Hovercraft:
	case Jeep:
	case Tank:
		if (can_board()) {
			remove(slot);                   // Before the engine is heard: others are told in this order.
			board(e.kind);
		}
		break;
	case Skateboard:
		if (can_board()) {
			board(e.kind);
			b.position.y = e.position.y / kCell * kCell + kStandOffset;
		}
		break;                              // He bends down for it first.
	case GlueAmmo:
		if (!b.in_control || b.glue_ammo >= 10) break;
		remove(slot);
		launch(w, Cargo::Ammo, w.to_view(e.position), w.data.rules.ammo_counter);
		b.glue_ammo = 10;
		break;
	case FloorBomb:
	case CeilingBomb:
	case HomingBombAsleep:
	case HomingBombAwake:
	case MovingBomb:
	case Bulldozer:
	case Fish:
	case Bird: touch_bomb(slot); break;
	case Wasp:
		if (!b.in_control || b.mode == Mode::Balloon || !vulnerable()) break;
		become(Mode::Balloon);
		w.play(Sound::Ouch, e.position);
		w.explode(ExplosionTransform, b.position, Shake::Balloon);
		break;
	case SlimeCreature: meet_creature(slot); break;
	case GlueBall: hit_by_glue(slot); break;
	case Treasure: take_treasure(slot); break;
	case RedKey: take_key(slot, Cargo::RedKey, DoorKey::Red); break;
	case GreenKey: take_key(slot, Cargo::GreenKey, DoorKey::Green); break;
	case BlueKey: take_key(slot, Cargo::BlueKey, DoorKey::Blue); break;
	case Egg:
		if (w.progress.lives >= 10 || !b.in_control) break;
		remove(slot);
		launch(w, Cargo::Egg, w.to_view(e.position), life_icon_place(w.progress.lives + 1));
		break;
	case Shield:
		if (b.has(Power::Shield) || b.has(Power::Lollipop) || !b.in_control) break;
		w.play(Sound::ShieldStart, e.position);
		remove(slot);
		start_power(Power::Shield);
		break;
	case Lollipop:
		if (b.has(Power::Shield) || b.has(Power::Lollipop) || !own_body || !b.in_control) break;
		remove(slot);
		b.start(Action::EatLollipop);
		b.power = Power::None;
		b.in_control = false;
		w.play(Sound::Lollipop, goal);
		break;
	case InvisibilityDrink:
		if (b.power != Power::None || !own_body || !b.in_control) break;
		remove(slot);
		b.start(Action::Drink);
		b.bumped_head = false;
		b.in_control = false;
		w.play(Sound::Drink, goal);
		break;
	case Charger:
		if ((b.power != Power::None && b.power != Power::Invisible) || !own_body || !b.in_control) break;
		b.start(Action::Charge);
		b.bumped_head = false;
		b.in_control = false;
		if (b.has(Power::Invisible)) w.power_gauge.visible = false;
		b.power = Power::Cloud;
		b.power_time = 100;
		w.play(Sound::Charge, goal);
		break;
	case Inverter:
		if (b.in_control) take_inverter(slot);
		break;
	case PlayerBomb1:
	case PlayerBomb2:
	case PlayerBomb3:
	case PlayerBomb4:
		if (b.in_control) touch_player_bomb(slot);
		break;
	case Dynamite:
		if (!b.in_control || b.dynamite != 0 || w.flight.cargo == Cargo::Dynamite || b.action != Action::Crouch) break;
		remove(slot);
		launch(w, Cargo::Dynamite, w.to_view(e.position), kDynamitePlace);
		break;
	case Crate: start_pushing(slot); break;
	default: break;
	}
}

void PlayerStep::touch_goal(int slot)
{
	int& pause = w.progress.goal_pause;
	if (pause != 0) {
		--pause;
		return;
	}
	pause = 50;
	const Entity e = w.entities[slot];
	if (w.progress.treasures < w.progress.total_treasures) {
		w.play(Sound::GoalLocked, e.position);
		return;
	}
	if (e.kind == EntityKind::GoldenKey) w.progress.found_golden_key = true;
	w.stop_engines();
	w.play(Sound::GoalReached, e.position);
	b.start(Action::Win);
	b.in_control = false;
	b.in_front = true;
	b.position.y = e.position.y;
}

// Bombs, bulldozers and biting animals.
void PlayerStep::touch_bomb(int slot)
{
	const Entity e = w.entities[slot];
	if (b.mode == Mode::Balloon && b.free_to_board() && one_of(e.kind, EntityKind::CeilingBomb, EntityKind::MovingBomb, EntityKind::HomingBombAsleep, EntityKind::HomingBombAwake)) {
		// It only pops the balloon.
		b.mode = Mode::OnFoot;
		b.airborne = true;
		b.power_time = 0;
		w.power_gauge.visible = false;
		w.explode(EntityKind::ExplosionBalloon, b.position, Shake::None);
		w.play(Sound::Spring, b.position);
		b.position.y += 4;
		b.velocity.y = 0;
		b.left_vehicle_at = b.position;
		return;
	}
	// In the second game a bomb waits until he has walked away from what he just left.
	if (!vulnerable() || (w.data.rules.second_game && !b.free_to_board())) return;

	const bool protected_by_vehicle = drives(b.mode) || b.mode == Mode::Skateboard;
	if (!protected_by_vehicle && (b.in_control || one_of(b.action, Action::Air, Action::Bump))) {
		if (out_of_body(b.mode)) b.airborne = true;
		kill_player(w, Action::BlownUp, Action::DeadAngel);
	}
	const bool animal = one_of(e.kind, EntityKind::Fish, EntityKind::Bird);
	remove(slot);
	w.explode(animal ? EntityKind::ExplosionAnimal : EntityKind::Explosion, e.position, animal ? Shake::HeavyBlast : Shake::Blast);
	if (!drives(b.mode)) w.stop_engines();
	w.play(Sound::Explosion, w.entities[slot].position);
}

// His own bombs can be picked up again, those of the others blow up.
void PlayerStep::touch_player_bomb(int slot)
{
	const Entity e = w.entities[slot];
	if (e.kind == player_bomb_of(w.net.team)) {
		if (b.bombs >= 5 || b.action != Action::Crouch) return;
		remove(slot);
		launch(w, Cargo::Bomb, w.to_view(e.position), w.data.rules.bomb_counter);
	} else if (vulnerable()) {
		remove(slot);
		kill_player(w, Action::BlownUp, Action::DeadAngel);
		w.spawn(EntityKind::ExplosionAnimal, w.entities[slot].position - Point{ 34, 34 });
		w.shake_a_little();
		if (!w.data.rules.death_scenes) w.stop_engines();
		w.play(Sound::Explosion, w.entities[slot].position);
	}
}

void PlayerStep::take_treasure(int slot)
{
	constexpr int kFirstLesson = 10;        // There the treasures count at once.
	const Point p = w.entities[slot].position;
	remove(slot);
	if (w.progress.mission == kFirstLesson) {
		++w.progress.treasures;
		open_treasure_doors(w);
		w.play(Sound::Treasure, w.entities[slot].position);
	} else {
		launch(w, Cargo::Treasure, w.to_view(p), kTreasureCounter);
	}
	if (w.data.rules.treasure_trails) burst(EntityKind::TreasureTrail, w.entities[slot].position);
}

void PlayerStep::take_key(int slot, Cargo cargo, DoorKey key)
{
	if (w.flight.cargo == cargo || b.has_key(key)) return;
	const Point p = w.entities[slot].position;
	remove(slot);
	launch(w, cargo, w.to_view(p), door_key_place(key));
	if (w.data.rules.treasure_trails) burst(EntityKind::TreasureTrail, w.entities[slot].position);
}

void PlayerStep::take_inverter(int slot)
{
	remove(slot);
	b.inverted = true;
	start_power(b.power);
	w.play(Sound::InvertStart, goal);
	w.spawn(EntityKind::InverterSpin, b.position, -56, false);
	burst(EntityKind::InverterStart, b.position);
	w.keys = mirrored(w.keys);
}

void PlayerStep::meet_creature(int slot)
{
	const Entity e = w.entities[slot];
	if (one_of(e.leg, Leg::Advance, Leg::Return) || !b.in_control || b.mode == Mode::Balloon || !vulnerable()) return;
	w.spawn(EntityKind::Tentacle, { b.position.x, (b.position.y + kCell - 10) / kCell * kCell + 4 });
	const bool in_vehicle = out_of_body(b.mode);
	get_stuck(Action::Glued);
	if (in_vehicle) {
		w.spawn(EntityKind::ExplosionAnimal, e.position - Point{ 34, 34 });
		w.stop_engines();
		w.play(Sound::Explosion, e.position);
		w.shake(Shake::Blast);
	} else {
		w.play(Sound::Glue, e.position);
	}
}

void PlayerStep::hit_by_glue(int slot)
{
	if (!vulnerable() || is_death(b.action) || one_of(b.action, Action::Win, Action::Bye, Action::Glued, Action::Electrocuted, Action::Hidden)) return;
	const bool rode = rides(b.mode);
	const Point place = w.entities[slot].position;
	remove(slot);
	get_stuck(Action::Glued);
	if (w.data.rules.glue_splashes) {
		splash_glue(w, place);
	} else if (rode) {
		// In the first game the vehicle blew up, and that was all.
		w.spawn(EntityKind::ExplosionAnimal, place - Point{ 34, 34 });
		w.stop_engines();
		w.play(Sound::Explosion, w.entities[slot].position);       // Usually the explosion, which took its place.
		w.shake_a_little();
	} else {
		w.play(Sound::Glue, place);
	}
}

// Glued or paralysed; the vehicle is gone.
void PlayerStep::get_stuck(Action how)
{
	b.start(how);
	b.in_control = false;
	b.bumped_head = false;
	b.restart_at_safe_place = true;
	if (over_air) b.airborne = true;
	if (!in_water(b.mode)) b.mode = Mode::OnFoot;
	if (how != Action::Glued) return;       // A shock leaves the gauge, even of a balloon that is gone.
	if (b.has(Power::Cloud) || b.has(Power::Invisible)) b.power = Power::None;
	w.power_gauge.visible = false;
}

void PlayerStep::start_pushing(int slot)
{
	if (b.mode != Mode::OnFoot || !b.in_control || b.action != Action::Walk) return;
	Point to = w.entities[slot].position;
	const bool faces_it = b.faces_left() ? b.position.x > to.x : b.position.x < to.x;
	if (faces_it) {
		to.x = b.position.x + (b.faces_left() ? -59 : 55);
		w.play(Sound::Push, to);
		b.pending_gesture = Action::PhewPush;
		b.pending_time = 0;
		b.start(Action::Push);
	}
	if (!push_crate(w, slot, to, false)) b.position.x = came_from.x;
}

// A player inside the electric cloud paralyses those who touch it.
void PlayerStep::meet_other_players()
{
	const auto box = [](Point p) { return Rect::inset(p, kPlayerSize, 16, 11, 16, 2); };
	int charged = kNobody;
	for (int i = 0; i < kTeams; ++i) {
		const RemotePlayer& other = w.net.players[static_cast<std::size_t>(i)];
		if (!other.visible()) continue;
		Rect r = box(other.position);
		if (other.power == Power::Cloud) r = { r.left - 40, r.top - 40, r.right + 40, r.bottom + 40 };
		if (!r.overlaps(box(b.position))) continue;
		if (other.power == Power::Cloud) charged = i;
		break;
	}
	if (charged == kNobody || in_water(b.mode) || !vulnerable() || !b.in_control || b.has(Power::Cloud) || b.has(Power::Invisible)) return;

	w.net.outbox.push({ WorldEvent::Kind::CloudTaken, 0, 0, 0, static_cast<std::int16_t>(charged) });
	const Mode was = b.mode;
	get_stuck(Action::Electrocuted);
	b.restart_at_safe_place = false;
	if (was == Mode::Helicopter) w.spawn(EntityKind::Helicopter, b.position - Point{ 0, kFloorGap });
	if (was == Mode::Hovercraft) w.spawn(EntityKind::Hovercraft, b.position - Point{ 0, kFloorGap });
	if (!b.on_lift()) {
		if (was == Mode::Jeep) w.spawn(EntityKind::Jeep, b.position);
		if (was == Mode::Tank) w.spawn(EntityKind::Tank, b.position);
		if (was == Mode::Skateboard) w.spawn(EntityKind::Skateboard, b.position - Point{ 0, 1 });
	}
	if (out_of_body(was)) w.stop_engines();
	w.play(Sound::Electrocute, b.position);
}

} // namespace blupi
