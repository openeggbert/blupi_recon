// Everything that moves Blupi by itself: vehicles, and being a balloon or flat.
#include "player/step.h"

#include <algorithm>

namespace blupi {

void PlayerStep::steer(int direction, Steering s)
{
	int& speed = b.velocity.x;
	if (direction == 0) {
		speed = approach(speed, 0, s.friction);
		return;
	}
	if (speed * direction < s.limit) speed += direction;
	if (s.stops_at_walls && w.data.rules.second_game && wall_beside(w, { goal.x + speed, goal.y }, direction < 0 ? Facing::Left : Facing::Right)) speed = 0;
}

void PlayerStep::rise_or_sink(int fastest_up, int fastest_down, int at_rest)
{
	int& speed = b.velocity.y;
	if (wants_up()) {
		if (speed > fastest_up) --speed;
	} else if (held(Key::Down)) {
		if (speed < fastest_down) ++speed;
	} else {
		speed = approach(speed, at_rest, 1);
	}
}

void PlayerStep::run_engine(bool high)
{
	const bool drives_now = drives(b.mode);
	const bool runs_high = drives_now ? w.engines.jeep_high : w.engines.helicopter_high;
	const bool runs_low = drives_now ? w.engines.jeep_low : w.engines.helicopter_low;
	const Sound high_sound = drives_now ? Sound::JeepHigh : Sound::HelicopterHigh;
	const Sound low_sound = drives_now ? Sound::JeepLow : Sound::HelicopterLow;
	if (high && runs_low) {
		w.stop(low_sound);
		w.play(high_sound, b.position, true);
	} else if (!high && runs_high) {
		w.stop(high_sound);
		w.play(low_sound, b.position, true);
	}
}

void PlayerStep::fly_helicopter()
{
	if (b.mode != Mode::Helicopter || (!b.in_control && b.action != Action::HelicopterFire)) return;
	if (held(Key::Fire) && b.fire_pause == 0 && !one_of(b.action, Action::Turn, Action::HelicopterFire) && over_air) {
		if (b.glue_ammo == 0) {
			w.play(Sound::FireEmpty, b.position);
		} else {
			b.start(Action::HelicopterFire);
			b.in_control = false;
		}
	}
	run_engine(over_air);

	int& climb = b.velocity.y;
	if (!one_of(b.action, Action::Turn, Action::HelicopterFire)) {
		if (over_air) {
			b.action = Action::Walk;
		} else {
			b.start(Action::Stand);
			climb = 0;
		}
	}
	rise_or_sink(-10, 12, 1);
	goal.y += climb;

	steer(direction(), { .limit = 16, .friction = 2, .stops_at_walls = true });
	goal.x += b.velocity.x;
	emit_exhaust();

	if (!held(Key::Down) || over_air || b.on_lift()) return;
	feet_gap(20, 22, b.position);
	if (!gap.any()) {
		get_out(EntityKind::Helicopter, kFloorGap);
		b.in_control = true;
	}
}

// It hovers a little above the ground and cannot climb higher.
void PlayerStep::fly_hovercraft()
{
	if (b.mode != Mode::Hovercraft || !b.in_control) return;
	run_engine(wants_up());

	int& climb = b.velocity.y;
	if (b.action != Action::Turn) {
		if (over_air) {
			b.action = Action::Walk;
		} else {
			if (b.action != Action::Stand) {
				b.start(Action::Stand);
				w.play(Sound::HoverLand, b.position);
			}
			climb = 0;
		}
	}
	const int lift = lift_below(w, b.position, kHoverHeight);
	const bool too_high = !blocked(w, feet(w, goal, -2, kHoverHeight - 1)) && lift == kNobody;
	if (wants_up() && !too_high) {
		if (climb == 0 && lift != kNobody) climb = -5;
		else if (climb > -5) --climb;
	} else if (held(Key::Down)) {
		if (climb < 12) climb += 5;
	} else if (climb < 12 && every(2)) {
		++climb;
	}
	goal.y += climb;

	steer(over_air ? direction() : 0, { .limit = 12, .friction = 1, .stops_at_walls = true });
	goal.x += b.velocity.x;
	emit_exhaust();

	if (!held(Key::Down) || over_air || b.on_lift()) return;
	feet_gap(20, 22, b.position);
	if (!gap.any()) {
		get_out(EntityKind::Hovercraft, kFloorGap);
		b.in_control = true;
	}
}

void PlayerStep::float_as_balloon()
{
	if (b.mode != Mode::Balloon || !b.in_control) return;
	int& climb = b.velocity.y;
	if (every(6)) {
		if (!wants_up() && held(Key::Down)) climb = climb < 0 ? climb + 1 : climb;
		else if (climb > (wants_up() ? -5 : -3)) --climb;
	}
	goal.y += climb;
	steer(direction(), { .limit = 10, .friction = 2, .stops_at_walls = true });
	goal.x += b.velocity.x;
}

void PlayerStep::crawl_crushed()
{
	if (b.mode != Mode::Crushed || !b.in_control) return;
	if (!over_air) b.velocity.y = 0;
	else if (b.velocity.y < 2) ++b.velocity.y;
	goal.y += b.velocity.y;
	steer(direction(), { .limit = over_air ? 7 : 4, .friction = 2, .stops_at_walls = true });
	if (b.velocity.x == 0 && !over_air) b.start(Action::Stand);
	goal.x += b.velocity.x;
}

// Jeep and tank.
void PlayerStep::drive()
{
	if (!drives(b.mode) || !b.in_control) return;
	const bool tank = b.mode == Mode::Tank;
	if (tank) fire_tank();
	if (b.velocity.x == 0 && b.action == Action::Walk) b.start(Action::Stand);
	run_engine(b.action != Action::Stand);

	int& speed_down = b.velocity.y;
	if (over_air) {
		if (speed_down < 50) speed_down += 5;
	} else {
		if (speed_down != 0) w.play(Sound::Land, b.position);
		speed_down = 0;
	}
	goal.y += speed_down;
	if (!b.on_lift()) {
		const Rect wheels = Rect::inset(goal, kPlayerSize, 20, kPlayerSize - 35, 20, 1);
		const int lift = lift_crossed(w, wheels, b.position, goal);
		if (speed_down >= 0 && lift != kNobody) {
			b.lift = lift;
			over_air = false;
			w.play(Sound::Land, goal);
			goal.y = w.entities[lift].position.y - kCell + kStandOffset;
		}
	}

	steer(direction(), tank ? Steering{ .limit = 12, .friction = 3 } : Steering{ .limit = 20, .friction = 2 });
	if (b.action == Action::Turn) b.velocity.x = 0;
	goal.x += b.velocity.x;
	emit_exhaust();

	if (held_any({ Key::Up, Key::Down }) && !over_air && !b.on_lift()) {
		if (tank) get_out(EntityKind::Tank, 0);
		else get_out(EntityKind::Jeep, kFloorGap);
	}
}

void PlayerStep::fire_tank()
{
	if (at(Action::TankFire, 6)) b.start(Action::Stand);
	if (!held(Key::Fire) || b.fire_pause != 0 || b.action == Action::Turn) return;
	if (b.glue_ammo == 0) {
		w.play(Sound::FireEmpty, b.position);
		return;
	}
	b.velocity.x -= forward(12);            // It kicks back.
	if (!w.spawn(EntityKind::GlueBall, b.position + Point{ forward(35), 0 }, forward(5))) return;
	b.start(Action::TankFire);
	w.play(Sound::Fire, b.position);
	b.fire_pause = 10;
	--b.glue_ammo;
}

void PlayerStep::ride_skateboard()
{
	if (b.mode != Mode::Skateboard || !b.in_control) return;
	constexpr int kStandingStill = 130;     // Somewhere calm in the standing animation.
	if (idle_keys() && b.action == Action::Walk) b.start(Action::Stand, kStandingStill);
	steer(direction(), { .limit = 15, .friction = 1 });
	if (b.action == Action::Turn) b.velocity.x = 0;
	goal.x += b.velocity.x;

	// In the first game the board could be let go in the air.
	const bool in_the_air = b.airborne && w.data.rules.second_game;
	if (held_any({ Key::Up, Key::Down }) && !over_air && !in_the_air && !b.on_lift() && b.velocity.x < 8) {
		b.mode = Mode::OnFoot;
		b.start(Action::SkateDrop);
		b.in_control = false;
		b.left_vehicle_at = b.position;
	}
}

void PlayerStep::take_or_drop_skateboard()
{
	if (at(Action::SkateTake, 8)) {
		if (const Touch t = entity_touching_player(w, b.position); t.slot != kNobody) remove(t.slot);
	}
	if (at(Action::SkateDrop, 12)) w.spawn(EntityKind::Skateboard, b.position - Point{ 0, kFloorGap - 1 });
	if (at(Action::SkateTake, 20) || at(Action::SkateDrop, 20)) b.stand_in_control();
}

void PlayerStep::get_out(EntityKind vehicle, int above_ground)
{
	w.spawn(vehicle, b.position - Point{ 0, above_ground });
	const bool drove = drives(b.mode);
	b.mode = Mode::OnFoot;
	b.start(Action::Stand);
	b.left_vehicle_at = b.position;
	w.stop(drove ? Sound::JeepHigh : Sound::HelicopterHigh);
	w.stop(drove ? Sound::JeepLow : Sound::HelicopterLow);
	w.play(drove ? Sound::JeepStop : Sound::HelicopterStop, b.position);
}

void PlayerStep::board(EntityKind vehicle)
{
	w.camera.look = {};
	b.airborne = false;
	b.velocity.x = 0;
	drop_hiding_powers();
	switch (vehicle) {
	case EntityKind::Helicopter:
	case EntityKind::Hovercraft:
		b.mode = vehicle == EntityKind::Helicopter ? Mode::Helicopter : Mode::Hovercraft;
		w.play(Sound::HelicopterStart, b.position);
		w.play(Sound::HelicopterLow, b.position, true);
		break;
	case EntityKind::Jeep:
	case EntityKind::Tank:
		b.mode = vehicle == EntityKind::Jeep ? Mode::Jeep : Mode::Tank;
		b.start(Action::Stand);
		w.play(Sound::JeepLow, b.position, true);
		break;
	default:
		b.mode = Mode::Skateboard;
		b.start(Action::SkateTake);
		b.in_control = false;
		break;
	}
}

void PlayerStep::wreck(Point place)
{
	b.mode = Mode::OnFoot;
	w.explode(EntityKind::ExplosionVehicle, place, Shake::Blast);
	w.stop_engines();
	w.play(Sound::Explosion, b.position);
}

void PlayerStep::emit_exhaust()
{
	if (b.action == Action::Turn) return;
	const auto puffs = [](int time, int period, std::initializer_list<int> at) { return std::ranges::contains(at, time % period); };
	int behind = 0, down = 0, speed = 20;
	bool puff = false;
	switch (b.mode) {
	case Mode::Helicopter:
		if (b.velocity.y < -5) puff = puffs(w.time, 20, { 0, 2, 5, 8, 10, 11, 16, 18 });
		else if (b.velocity.x == 0) puff = puffs(w.time, 50, { 0, 12, 30 });
		else puff = puffs(w.time, 20, { 0, 3, 5, 11, 15 });
		behind = 22;
		break;
	case Mode::Hovercraft:
		if (!wants_up()) {
			puff = puffs(w.time, 50, { 0, 12, 30 });
			behind = 30;
		} else {
			puff = puffs(w.time, 20, { 0, 2, 5, 8, 11, 13, 14, 18 });
			if (!puff) break;
			speed = 58;                     // Downwards.
			behind = w.random.between(-10, 10);
			down = 22;
		}
		break;
	case Mode::Jeep:
		puff = b.velocity.x == 0 ? puffs(b.action_time, 50, { 0, 12, 20, 35 }) : puffs(b.action_time, 20, { 0, 3, 5, 11, 15 });
		behind = 32;
		break;
	case Mode::Tank:
		puff = b.velocity.x == 0 ? puffs(b.action_time, 50, { 0, 15, 28 }) : puffs(b.action_time, 20, { 0, 4, 12 });
		behind = 35;
		break;
	default: break;
	}
	if (!puff) return;
	const bool sideways = speed < 50;
	const int dx = b.faces_left() ? behind : 5 - behind;
	w.spawn(EntityKind::Exhaust, b.position + Point{ dx, down }, sideways ? -forward(speed) : speed);
}

// The rotor does not survive touching a ceiling.
void PlayerStep::crash_helicopter()
{
	if (b.mode != Mode::Helicopter || b.position.y <= 2 || !b.in_control || !vulnerable()) return;
	if (!blocked(w, feet(w, goal, 4 - kPlayerSize, 20 - kPlayerSize))) return;
	b.start(Action::Stand);
	wreck(b.position);
}

void PlayerStep::sink_vehicle()
{
	if (!rides(b.mode) || !b.in_control || (!at_water_surface(w, b.position) && !under_water(w, b.position))) return;
	b.start(Action::Stand);
	wreck(b.position);
}

} // namespace blupi
