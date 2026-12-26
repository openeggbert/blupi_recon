#include "player/step.h"

#include "sim/flight.h"

#include <cstdlib>

namespace blupi {

void step_player(World& w) { PlayerStep(w).run(); }

void PlayerStep::run()
{
	if (w.data.rules.leaves_walls) leave_walls(w);
	goal = b.position;
	jumped = b.airborne;
	previous_action = b.action;

	// What the world does to him
	be_carried();
	be_blown();
	look_around();
	start_falling();
	bounce_on_spring();

	// What he does himself
	jump();
	fall();
	finish_action();
	look_up_and_down();
	grab_crate();
	interrupt_looking();
	walk(Facing::Left);
	walk(Facing::Right);
	finish_turning();
	stop_walking();
	step_aside();
	fly_helicopter();
	fly_hovercraft();
	float_as_balloon();
	crawl_crushed();
	drive();
	ride_skateboard();
	take_or_drop_skateboard();
	swim();
	hang_on_bar();
	use_items();

	move_to_goal();
	sway_at_edges();
	finish_swaying();
	choose_picture();

	// What follows from where he is now
	spend_powers();
	leave_trail();
	if (b.lift_pause > 0) --b.lift_pause;
	crash_helicopter();
	enter_and_leave_water();
	sink_vehicle();
	grab_bar();
	if (b.bar_pause > 0) --b.bar_pause;
	touch_fan();
	enter_portal();
	touch_deadly_tiles();
	meet_entities();
	meet_other_players();
	move_crates();
	gesture();
	pass_time();

	finish_teleporting();
	finish_dying();
	win_when_left_alone();
	fall_out_of_world();
	leave_mission();
	stop_mocking();
	remember_safe_place();
	follow_with_camera();
	w.previous_keys = w.keys;
}

void PlayerStep::be_carried()
{
	if (b.lift_motion == Point{}) return;
	goal += b.lift_motion;
	Rect r = body(w, b.position);
	r.top = b.position.y + 11;
	r.bottom = b.position.y + kPlayerSize - 2;
	sweep(w, r, b.position, goal);
}

void PlayerStep::be_blown()
{
	b.in_wind = false;
	if (b.on_lift() || drives(b.mode) || b.mode == Mode::Skateboard || !b.in_control) return;
	const int t = w.tiles.front_at({ goal.x + kPlayerSize / 2, goal.y + kPlayerSize / 2 });
	if (!tile::within(t, tile::kWindLeft, tile::kLastWind)) return;
	if (t == tile::kWindLeft) goal.x -= 9;
	if (t == tile::kWindRight) goal.x += 9;
	if (t == tile::kWindUp) goal.y -= 20;
	if (t == tile::kWindDown) goal.y += 20;
	b.in_wind = true;
	sweep(w, Rect::inset(b.position, kPlayerSize, 12, 11, 12, 2), b.position, goal);
}

void PlayerStep::look_around()
{
	over_air = !b.on_lift() && !blocked(w, feet(w, goal, -2, -1));
	head_blocked = blocked(w, feet(w, goal, 10 - kPlayerSize, 20 - kPlayerSize));
	ceiling = w.blocking_tile;
}

bool PlayerStep::go(Point to) { return sweep(w, body(w, b.position), b.position, goal = to); }

// A wall does not stop Blupi completely: when he cannot go sideways, he may
// still fall or rise, and the other way round.
void PlayerStep::move_to_goal()
{
	const Point wish = goal;
	const auto stuck_sideways = [&] { return goal.x == b.position.x && wish.x != b.position.x; };
	const auto stuck_vertically = [&] { return goal.y == b.position.y && wish.y != b.position.y; };
	const auto only_vertically = [&] { go({ goal.x, wish.y }); };
	const auto only_sideways = [&] { go({ wish.x, goal.y }); };

	go(wish);
	if (jumped && stuck_sideways()) only_vertically();
	if (b.in_wind && stuck_vertically()) only_sideways();
	if (b.on_lift() && stuck_sideways()) only_vertically();
	if (out_of_body(b.mode) || b.mode == Mode::Swimming) {
		if (stuck_sideways()) only_vertically();
		else if (stuck_vertically()) only_sideways();
	}
	came_from = b.position;
	b.position = goal;
}

void PlayerStep::pass_time()
{
	const auto far = [](int v, int from) { return v - 30 > from || v + 30 < from; };
	if (far(b.position.x, b.left_vehicle_at.x) || far(b.position.y, b.left_vehicle_at.y)) b.left_vehicle_at.x = -1;
	if (b.fire_pause > 0) --b.fire_pause;
}

void PlayerStep::feet_gap(int from, int to, Point p)
{
	const int top = p.y + kPlayerSize - 2, bottom = p.y + kPlayerSize;
	gap.left = !blocked(w, { p.x + from, top, p.x + to, bottom });
	gap.right = !blocked(w, { p.x + kPlayerSize - to, top, p.x + kPlayerSize - from, bottom });
}

void PlayerStep::burst(EntityKind kind, Point p)
{
	for (int speed : { -60, 60, 10, -10 }) w.spawn(kind, p, speed, false);
}

void PlayerStep::remember_safe_place()
{
	const Point p = b.position;
	if (!b.in_control || b.airborne || transformed(b.mode) || b.has(Power::Shield) || gap.any() || b.on_lift()) return;
	if (w.data.rules.careful_safe_places) {
		if (flies(b.mode) && !stands_on_ground(w)) return;
		if (in_lava(w, p) || in_slime_trap(w, p) || under_slime_drip(w, p, true) || in_saw(w, p) || switch_at(w, p) || bridge_at(w, p)
			|| teleporter_at(w, p) != tile::kNone || under_lightning(w, p) || on_vanishing_block(w, p))
			return;
		const Point cell{ (p.x + kCell / 2) / kCell, (p.y + kCell / 2) / kCell };
		if (w.ball_path.marked(cell) || w.travel_path.marked(cell)) return;
	} else if (b.mode == Mode::Helicopter) {
		return;
	}

	// The oldest of the last ten is far enough from what may kill him now.
	if (b.safe_trail_length > 0) b.safe_place = b.safe_trail[0];
	b.remember_safe_place(p);
}

void PlayerStep::follow_with_camera()
{
	Camera& c = w.camera;
	const Point aim = b.position + c.look;
	constexpr int kSlow = 8;
	const int far_x = std::abs(c.target.x - aim.x) - 160;
	const int far_y = std::abs(c.target.y - aim.y) - 80;
	const int speed = kSlow + std::max(far_x, 0) / 4 + std::max(far_y, 0) / 4;
	c.target = { approach(c.target.x, aim.x, speed), approach(c.target.y, aim.y, speed) };
	// The camera stays where Blupi became an angel or fell into lava.
	if (!one_of(b.action, Action::DeadAngel, Action::DeadLava)) c.position = w.view_around(c.target);

	if (w.time % 4 == 0) w.update_engine_sounds(b.position);
	step_flight(w);
}

} // namespace blupi
