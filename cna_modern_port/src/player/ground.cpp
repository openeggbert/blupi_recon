// Blupi on his own feet: walking, jumping, falling, pushing crates, and the
// gestures he makes in between.
#include "player/step.h"

#include <algorithm>
#include <climits>
#include <cstdlib>

namespace blupi {
namespace {

// The actions during which he does not start looking up or down.
constexpr bool is_busy(Action a)
{
	return one_of(a, Action::Turn, Action::Jump, Action::Air, Action::Vertigo, Action::Advance, Action::Recede);
}

constexpr bool looks_or_pulls(Action a) { return one_of(a, Action::LookUp, Action::Crouch, Action::Pull); }

} // namespace

void PlayerStep::start_falling()
{
	if (b.airborne || !on_feet() || !over_air || !b.in_control) return;
	b.start(Action::Air);
	b.velocity.y = 1;
	b.airborne = jumped = true;
}

void PlayerStep::bounce_on_spring()
{
	if (in_water(b.mode) || b.mode == Mode::Hanging || b.airborne || !on_spring(w, goal)) return;
	if (rides(b.mode) && vulnerable()) wreck(goal);
	if (b.in_control && !is_death(b.action)) b.start(Action::Air);

	if (!held(Key::Jump) || !b.in_control) b.velocity.y = power_or(-16, -10);
	else if (held(Key::Up)) b.velocity.y = power_or(-29, -25);
	else if (held(Key::Down)) b.velocity.y = power_or(-19, -16);
	else b.velocity.y = power_or(-25, -19);
	b.airborne = jumped = true;
	w.play(Sound::Spring, goal);
}

void PlayerStep::jump()
{
	if (!held(Key::Jump) || !on_feet() || !b.in_control) return;
	if (!one_of(b.action, Action::Jump, Action::Turn) && !b.airborne) b.start(Action::Jump);
	if (!at(Action::Jump, 3)) return;       // He crouches first.

	struct Leap { Sound sound; int strong, normal; };
	Leap leap{ Sound::Jump, -22, -16 };
	if (b.mode == Mode::Skateboard) leap = { Sound::Jump, -17, -13 };
	else if (held(Key::Up)) leap = { Sound::JumpHigh, -26, -22 };
	else if (held(Key::Down)) leap = { Sound::JumpLow, -16, -12 };
	b.start(Action::Air);
	w.play(leap.sound, goal);
	b.velocity.y = power_or(leap.strong, leap.normal);
	b.airborne = jumped = true;
}

void PlayerStep::fall()
{
	if (!b.airborne) return;
	int& speed = b.velocity.y;
	if (head_blocked && speed < 0) {
		if (speed < w.data.rules.soft_bump_limit && !is_death(b.action) && b.mode != Mode::Skateboard) {
			b.bumped_head = true;
			w.play(Sound::Ouch, goal);
		} else {
			w.play(surface_sound(w, Sound::HitCeiling, ceiling), goal);
		}
		speed = 1;
	}
	goal.y += speed * 2;
	if (speed < 20) speed += 2;
	if (speed < 0) return;

	if (blocked(w, feet(w, goal, -30, -1))) {
		goal.y = goal.y / 32 * 32 + kStandOffset;
		if (!on_spring(w, goal)) w.play(surface_sound(w, Sound::Land, w.blocking_tile), goal);
		land(goal);
	}
	const Rect soles = Rect::inset(goal, kPlayerSize, 20, kPlayerSize - 35, 20, 1);
	if (const int lift = lift_crossed(w, soles, b.position, goal); lift != kNobody) {
		b.lift = lift;
		over_air = false;
		w.play(Sound::Land, goal);
		land({ goal.x, w.entities[lift].position.y - kCell + kStandOffset });
	}
}

void PlayerStep::land(Point place)
{
	goal = place;
	if (b.in_control) b.start(Action::Landing);
	b.airborne = false;
	if (b.bumped_head) {
		b.bumped_head = false;
		b.start(Action::Bump);
	}
}

// Many actions end after a certain time, or do something on the way.
void PlayerStep::finish_action()
{
	const int time = b.action_time;
	const auto done_at = [&](int end) { if (time == end) b.stand_in_control(); };
	const auto magic = [&](Power p, Sound s) {
		b.stand_in_control();
		b.power = p;
		b.power_time = 100;
		w.power_gauge.visible = true;
		w.play(s, goal);
	};
	const auto laugh = [&](int start, int end) {
		if (time == start) {
			w.play(Sound::Mock, b.position);
			b.mock_pause = 200;
		}
		done_at(end);
	};
	switch (b.action) {
	case Action::Bump: done_at(30); break;
	case Action::Charge:
		if (time == 64) magic(Power::Cloud, Sound::CloudStart);
		break;
	case Action::EatLollipop:
	case Action::Drink:
		if (time != 36) break;
		b.trail_position = b.position;
		if (b.action == Action::Drink) magic(Power::Invisible, Sound::HideStart);
		else magic(Power::Lollipop, Sound::PowerStart);
		break;
	case Action::HelicopterFire:
		if (time == 8) {
			Point muzzle = b.position + Point{ 0, 40 };
			if (b.velocity.y > 0) muzzle.y += b.velocity.y * 4;
			b.velocity.y -= 10;
			if (w.spawn(EntityKind::GlueBall, muzzle, 55)) {
				w.play(Sound::Fire, b.position);
				b.fire_pause = 10;
				--b.glue_ammo;
			}
		}
		done_at(14);
		break;
	case Action::PhewWater:
	case Action::PhewPush: done_at(29); break;
	case Action::PlaceBomb: done_at(32); break;
	case Action::Shrug: done_at(34); break;
	case Action::Scared: {
		if (time != 40) break;
		b.stand_in_control();
		// Still beside the bomb? A step back, if there is no other one.
		const Touch bomb = entity_touching_player(w, goal);
		if (bomb.slot == kNobody || bomb.near || goal.y - kFloorGap != w.entities[bomb.slot].position.y) break;
		const int x = w.entities[bomb.slot].position.x;
		const bool in_front = b.faces_left() ? goal.x > x : goal.x < x;
		if (in_front && entity_touching_player(w, { goal.x - forward(16), goal.y }).slot == kNobody) b.start(Action::Recede);
		break;
	}
	case Action::PhewHang:
		if (time == 4) w.play(Sound::Scared, b.position);
		done_at(44);
		break;
	case Action::Mock: laugh(1, 92); break;
	case Action::MockBack: laugh(6, 104); break;
	case Action::MockCreature:
		if (time == 4) w.play(Sound::Scared, b.position);
		done_at(60);
		break;
	case Action::WalkStop:
		if (time == 3) b.start(Action::Stand);
		break;
	case Action::Landing:
		if (time == 5) b.start(Action::Stand);
		break;
	case Action::LandBounce:
		if (time != 2) break;
		b.start(Action::Air);
		b.velocity.y = -12;
		b.airborne = jumped = true;
		break;
	default: break;
	}
}

void PlayerStep::look_up_and_down()
{
	const bool ready = b.mode == Mode::OnFoot && !b.airborne && b.in_control;
	const bool only_down = held(Key::Down) && !held_any({ Key::Jump, Key::Left, Key::Right });
	const auto may_crouch = [&] { return !is_busy(b.action) && !one_of(b.action, Action::Crouch, Action::PullReady); };
	if (ready && pressed(Key::Up) && !is_busy(b.action)) b.start(Action::LookUp);
	if (ready && released(Key::Up)) b.start(Action::Stand);
	if (ready && pressed(Key::Down) && may_crouch()) b.start(Action::Crouch);
	if (ready && only_down && may_crouch()) b.start(Action::Crouch);
	if (ready && released(Key::Down)) b.start(Action::Stand);

	if (at(Action::LookUp, 4)) {
		w.camera.look.y = -150;
		w.play(Sound::LookUp, goal);
	}
	if (at(Action::Crouch, 4)) {
		w.camera.look.y = 150;
		w.play(Sound::Crouch, goal);
	}
}

// Down takes hold of a crate in front of him, together with the key away from
// it he pulls.
void PlayerStep::grab_crate()
{
	if (b.mode != Mode::OnFoot || !b.in_control) return;
	const auto take_hold = [&](Action a) {
		b.start(a);
		w.camera.look.y = 0;
		w.play(Sound::Pull, goal);
	};
	const Key away = b.faces_left() ? Key::Right : Key::Left;
	const Key towards = b.faces_left() ? Key::Left : Key::Right;
	if (held(Key::Down) && !held_any({ Key::Jump, Key::Left, Key::Right }) && b.action != Action::PullReady) {
		if (const int crate = crate_in_front(w); crate != kNobody) {
			const int x = w.entities[crate].position.x;
			goal.x = b.faces_left() ? x + kCell - 5 : x - kPlayerSize + 5;
			take_hold(Action::PullReady);
		}
	}
	if (held(Key::Down) && held(away) && !held_any({ Key::Jump, towards }) && b.action != Action::Pull && crate_in_front(w) != kNobody) take_hold(Action::Pull);
	if (b.action == Action::Pull && b.pending_gesture != Action::Shrug) {
		b.pending_gesture = Action::Shrug;
		b.pending_time = 0;
	}
}

// Turning left or right while looking up or down starts from standing.
void PlayerStep::interrupt_looking()
{
	if (one_of(b.action, Action::PullReady, Action::Pull) || !b.in_control || !held_any({ Key::Up, Key::Down })) return;
	for (Key k : { Key::Left, Key::Right })
		if ((pressed(k) && !b.airborne) || released(k)) b.start(Action::Stand);
}

void PlayerStep::walk(Facing to)
{
	const bool wanted = to == Facing::Left ? wants_left() : wants_right();
	if (!wanted || !b.in_control) return;
	const int sign = to == Facing::Left ? -1 : 1;

	// Something rolling must slow down before it can turn.
	const bool too_fast = (drives(b.mode) || b.mode == Mode::Skateboard) && std::abs(b.velocity.x) > 8;
	if (b.facing != to && !one_of(b.action, Action::Turn, Action::AirTurn) && !looks_or_pulls(b.action) && !too_fast) {
		w.play(Sound::Turn, goal);
		b.start(b.airborne ? Action::AirTurn : Action::Turn);
		if (b.airborne) b.facing = to;
	}
	if (b.facing != to) {
		if (b.action == Action::Pull) goal.x += sign * crate_speed(w, 3);
		return;
	}
	if (!one_of(b.action, Action::Walk, Action::Push, Action::Jump) && !looks_or_pulls(b.action) && !b.airborne) b.start(Action::Walk);
	if (one_of(b.action, Action::Turn, Action::Jump) || looks_or_pulls(b.action) || b.mode != Mode::OnFoot) return;
	if (b.action == Action::Push) {
		goal.x += sign * crate_speed(w, 5);
	} else {
		const int pace = b.airborne ? 3 : std::min(b.action_time, 3);
		const int speed = w.data.walk_speed[static_cast<std::size_t>(pace)];
		goal.x += sign * power_or(speed * 3 / 2, speed);
	}
}

void PlayerStep::finish_turning()
{
	struct Turn { int time; Action then; };
	const Turn turn = [&]() -> Turn {
		switch (b.mode) {
		case Mode::Helicopter:
		case Mode::Swimming:
		case Mode::Surfacing: return { 10, Action::Walk };
		case Mode::Hovercraft: return { 7, Action::Walk };
		case Mode::Jeep:
		case Mode::Skateboard: return { 7, Action::Stand };
		case Mode::Tank: return { 12, Action::Stand };
		case Mode::Hanging: return { 10, Action::Stand };
		default: return { 6, Action::Stand };
		}
	}();
	if (at(Action::Turn, turn.time)) {
		b.facing = opposite(b.facing);
		b.start(turn.then, turn.then == Action::Walk ? b.action_time : 0);     // Goes on moving.
	} else if (at(Action::AirTurn, 6) && (b.mode == Mode::OnFoot || transformed(b.mode))) {
		b.start(Action::Air);
	}
}

void PlayerStep::stop_walking()
{
	if (b.mode != Mode::Hanging && at(Action::Jump, 3)) b.start(Action::Stand);
	if (!idle_keys() && !(held(Key::Left) && held(Key::Right))) return;
	if (!one_of(b.mode, Mode::OnFoot, Mode::Hanging) || !b.in_control) return;

	if (one_of(b.action, Action::Push, Action::LookUp)) {
		b.start(Action::Stand);
	} else if (b.action == Action::Walk) {
		b.start(b.mode == Mode::Hanging || b.action_time < 10 ? Action::Stand : Action::WalkStop);
	} else if (b.action == Action::Crouch) {
		b.start(Action::Stand);
		w.play(Sound::StandUp, goal);
	}
	w.camera.look.y = 0;
	if (previous_action == Action::Push) w.stop(Sound::Push);
	if (one_of(previous_action, Action::Pull, Action::PullReady)) w.stop(Sound::Pull);
}

// Small steps away from an edge, and the end of moving without keys.
void PlayerStep::step_aside()
{
	if (!b.in_control) return;
	if (one_of(b.mode, Mode::OnFoot, Mode::Helicopter, Mode::Hovercraft, Mode::Hanging)) {
		if (b.action == Action::Recede) goal.x -= forward(4);
		if (b.action == Action::Advance) goal.x += forward(4);
	}
	if (!idle_keys()) return;
	if ((drives(b.mode) || b.mode == Mode::Skateboard) && b.action == Action::Advance) goal.x += forward(5);
	if (in_water(b.mode) && b.action == Action::Walk) b.start(Action::Stand);
}

void PlayerStep::use_items()
{
	if (!held(Key::Fire) || out_of_body(b.mode) || over_air || b.on_lift() || !b.in_control) return;
	if (b.dynamite > 0) {
		drop_item(EntityKind::LitDynamite, b.dynamite);
	} else if (b.bombs > 0) {
		drop_item(player_bomb_of(w.net.team), b.bombs);
	} else {
		b.start(Action::Shrug);
		w.play(Sound::FireEmpty, b.position);
	}
}

void PlayerStep::drop_item(EntityKind kind, int& stock)
{
	const auto room = [&] {
		if (is_player_bomb(kind)) {
			const Touch t = entity_touching_player(w, goal);
			if (t.slot != kNobody && w.entities[t.slot].kind == kind) return false;
		}
		feet_gap(18, 20, goal);
		if (is_player_bomb(kind) && charger_near(w, goal) != kNobody) return false;
		return !gap.any();
	};
	if (room() && w.spawn(kind, goal)) {
		b.start(Action::PlaceBomb);
		b.in_control = false;
		w.play(Sound::PlaceBomb, goal);
		--stock;
	} else {
		b.start(Action::Shrug);
		w.play(Sound::Error, goal);
	}
}

void PlayerStep::sway_at_edges()
{
	if (!b.in_control) return;
	const auto look_down = [&](int from, int to) {
		if (b.on_lift()) gap = edges_on_lift(w, b.lift);
		else feet_gap(from, to, goal);
	};

	if (one_of(b.mode, Mode::OnFoot, Mode::Helicopter, Mode::Hovercraft)) {
		if (!one_of(b.action, Action::Stand, Action::WalkStop, Action::LookUp, Action::Crouch) || b.airborne) return;
		look_down(24, 26);
		const bool ahead = b.faces_left() ? gap.left : gap.right;
		const bool behind = b.faces_left() ? gap.right : gap.left;
		if (ahead && !behind) {
			if (flies(b.mode) || is_sliding(w, b.lift)) {
				b.start(Action::Recede);
			} else {
				w.play(Sound::Vertigo, goal);
				b.start(Action::Vertigo);
			}
		}
		// In the first game a helicopter that drew back went forward again at once.
		const bool undecided = w.data.rules.second_game ? !(ahead && !behind) : b.action != Action::Vertigo;
		if (undecided && gap.any()) {
			if (!flies(b.mode)) w.play(Sound::Vertigo, goal);
			b.start(Action::Advance);
		}
	} else if (b.action == Action::Stand && (drives(b.mode) || b.mode == Mode::Skateboard)) {
		if (drives(b.mode) && w.data.rules.second_game) look_down(2, 18);
		else if (drives(b.mode)) look_down(20, 22);
		else look_down(12, 19);
		if (gap.left != gap.right) b.start(Action::Advance);
	}
}

void PlayerStep::finish_swaying()
{
	if (!b.in_control) return;
	if (at(Action::Vertigo, 16)) b.start(Action::Recede);
	if (at(Action::Recede, 3)) {
		b.start(Action::Stand);
		b.pending_gesture = Action::None;
	}
	if (at(Action::Advance, drives(b.mode) || b.mode == Mode::Skateboard ? 10 : 5)) b.start(Action::Stand);
}

// Keeps the crate he holds in front of his hands.
void PlayerStep::move_crates()
{
	if (!one_of(b.action, Action::Push, Action::Pull) || !b.in_control) return;
	const bool pulling = b.action == Action::Pull;
	const int crate = crate_in_front(w);
	if (crate == kNobody) {
		b.start(Action::Stand);
		return;
	}
	Point to = w.entities[crate].position;
	to.x = b.position.x + (b.faces_left() ? -59 : 55);
	if (push_crate(w, crate, to, pulling)) return;
	if (pulling) b.start(Action::Stand);
	else b.position.x = came_from.x;
}

// When he stands still he shows what the last seconds were like.
void PlayerStep::gesture()
{
	if (one_of(b.mode, Mode::OnFoot, Mode::Hanging) && b.in_control) {
		if (at(Action::PhewPush, 4)) w.play(Sound::Phew, b.position);
		struct Gesture { Action action; int after, before; std::optional<Sound> sound; };
		static const Gesture kGestures[] = {
			{ Action::PhewWater, 50, INT_MAX, Sound::Phew }, { Action::PhewPush, 50, INT_MAX, {} }, { Action::PhewHang, 10, 50, {} },
			{ Action::Shrug, 60, INT_MAX, Sound::Shrug }, { Action::Scared, -1, 10, Sound::BombScare },
			{ Action::Mock, -1, 20, {} }, { Action::MockBack, -1, 20, {} }, { Action::MockCreature, -1, 20, {} },
		};
		const auto g = std::ranges::find(kGestures, b.pending_gesture, &Gesture::action);
		if (g != std::end(kGestures) && b.action == Action::Stand) {
			if (b.pending_time > g->after && b.pending_time < g->before) {
				b.start(g->action);
				if (g->sound) w.play(*g->sound, b.position);
			}
			b.pending_gesture = Action::None;
		}
	}
	if (b.action == Action::Walk && !one_of(b.pending_gesture, Action::Mock, Action::MockBack, Action::MockCreature) && !in_water(b.mode))
		b.pending_gesture = Action::None;
	if (b.pending_gesture != Action::None) ++b.pending_time;
	if (b.mock_pause > 0) --b.mock_pause;
}

} // namespace blupi
