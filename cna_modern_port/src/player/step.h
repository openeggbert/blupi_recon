// The parts of step_player(). One object lives for one tick; its members are
// what the parts tell each other. The order of the parts is part of the rules:
// many of them decide by what an earlier one has just changed.
#pragma once

#include "entity/systems.h"
#include "player/body.h"
#include "player/player_step.h"
#include "sim/collision.h"
#include "sim/tile_rules.h"
#include "sim/world.h"

namespace blupi {

class PlayerStep {
public:
	explicit PlayerStep(World& world) : w(world), b(world.player) {}
	void run();

private:
	World& w;
	Player& b;
	Point goal;                         // Where Blupi wants to be after this tick.
	Point came_from;                    // Where he was before moving.
	bool over_air = false;              // No floor under him.
	bool jumped = false;                // In the air at some time of this tick.
	bool head_blocked = false;          // Something solid at his head...
	int ceiling = tile::kNone;          // ...of this tile.
	Action previous_action{};
	Edges gap;                          // Which of his feet has nothing under it.

	// --- Questions
	bool held(Key k) const { return w.keys.has(k); }
	bool held_any(Keys k) const { return w.keys.any(k); }
	bool pressed(Key k) const { return w.keys.has(k) && !w.previous_keys.has(k); }
	bool released(Key k) const { return !w.keys.has(k) && w.previous_keys.has(k); }
	bool idle_keys() const { return w.keys.without(Key::Fire).empty(); }
	bool wants_up() const { return held_any({ Key::Up, Key::Jump }); }
	bool wants_left() const { return held(Key::Left) && !held(Key::Right); }
	bool wants_right() const { return held(Key::Right) && !held(Key::Left); }
	bool vulnerable() const { return !b.has(Power::Shield) && !w.cheats.invincible; }
	bool on_feet() const { return one_of(b.mode, Mode::OnFoot, Mode::Skateboard); }
	bool at(Action a, int time) const { return b.action == a && b.action_time == time; }
	bool every(int ticks) const { return w.time % ticks == 0; }
	int power_or(int strong, int normal) const { return b.has(Power::Lollipop) ? strong : normal; }
	int forward(int distance) const { return b.faces_left() ? -distance : distance; }

	// --- step.cpp: the frame of the tick
	void be_carried();
	void be_blown();
	void look_around();
	void move_to_goal();
	bool go(Point to);
	void remember_safe_place();
	void follow_with_camera();

	// --- ground.cpp: on his own feet
	void start_falling();
	void bounce_on_spring();
	void jump();
	void fall();
	void land(Point place);
	void finish_action();
	void look_up_and_down();
	void grab_crate();
	void interrupt_looking();
	void walk(Facing to);
	void finish_turning();
	void stop_walking();
	void step_aside();
	void use_items();
	void drop_item(EntityKind kind, int& stock);
	void sway_at_edges();
	void finish_swaying();
	void move_crates();
	void gesture();

	// --- vehicles.cpp
	struct Steering { int limit, friction; bool stops_at_walls = false; };
	int direction() const { return wants_left() ? -1 : wants_right() ? 1 : 0; }
	void steer(int direction, Steering s);
	void rise_or_sink(int fastest_up, int fastest_down, int at_rest);
	void fly_helicopter();
	void fly_hovercraft();
	void float_as_balloon();
	void crawl_crushed();
	void drive();
	void fire_tank();
	void ride_skateboard();
	void take_or_drop_skateboard();
	void run_engine(bool high);
	void get_out(EntityKind vehicle, int above_ground);
	bool can_board() const { return b.mode == Mode::OnFoot && b.in_control && b.free_to_board(); }
	void board(EntityKind vehicle);
	void wreck(Point place);
	void emit_exhaust();
	void crash_helicopter();
	void sink_vehicle();

	// --- water.cpp
	void swim();
	void breathe();
	void enter_and_leave_water();
	void leave_water(Action a, Point velocity, bool airborne);
	void splash();
	void paddle();
	void make_bubbles();

	// --- bars.cpp
	void hang_on_bar();
	void grab_bar();

	// --- powers.cpp
	void spend_powers();
	bool runs_out(int ticks_per_step);
	void leave_trail();
	void start_power(Power p);
	void drop_hiding_powers();          // Cloud and invisibility.
	void become(Mode m);

	// --- hazards.cpp
	void touch_fan();
	void enter_portal();
	void touch_deadly_tiles();
	void touch_machines();
	void align_to_floor() { b.position.y = b.position.y / kCell * kCell + kStandOffset; }

	// --- encounters.cpp
	void meet_entities();
	void touch(int slot);
	void touch_goal(int slot);
	void touch_bomb(int slot);
	void touch_player_bomb(int slot);
	void take_treasure(int slot);
	void take_key(int slot, Cargo cargo, DoorKey key);
	void take_inverter(int slot);
	void meet_creature(int slot);
	void hit_by_glue(int slot);
	void get_stuck(Action how);
	void start_pushing(int slot);
	void remove(int slot);
	void meet_other_players();

	// --- endings.cpp: teleporting, dying, winning, leaving
	void pass_time();
	void finish_teleporting();
	void finish_dying();
	void win_when_left_alone();
	void fall_out_of_world();
	void leave_mission();
	void stop_mocking();

	// --- picture.cpp
	void choose_picture();

	// --- Helpers of several parts
	// Which foot stands over nothing? The strips are `from`..`to` pixels from his sides.
	void feet_gap(int from, int to, Point p);
	// Four of a kind fly apart in all directions.
	void burst(EntityKind kind, Point p);
};

void lose_abilities(World& w);          // Whatever he rode, wore or wanted to show.

} // namespace blupi
