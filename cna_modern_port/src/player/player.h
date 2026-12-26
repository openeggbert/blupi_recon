// Blupi himself: what he does, rides, carries and suffers from.
#pragma once

#include "core/facing.h"
#include "core/geometry.h"
#include "core/one_of.h"
#include "core/units.h"
#include "data/game_data.h"
#include "entity/entity.h"

#include <array>

namespace blupi {

// What Blupi's animation shows. The numbers are used in saved games.
enum class Action {
	None = 0, Stand = 1, Walk = 2, Turn = 3, Jump = 4, Air = 5, Crouch = 6, LookUp = 7, Vertigo = 8, Recede = 9, Advance = 10,
	BlownUp = 11, Win = 13, Push = 14, HelicopterIdle = 15, HelicopterFly = 16, HelicopterTurn = 17,
	SwimIdle = 18, Swim = 19, SwimTurn = 20, SurfaceIdle = 21, SurfaceSwim = 22, SurfaceTurn = 23, Drown = 24,
	JeepIdle = 25, JeepDrive = 26, JeepTurn = 27, PullReady = 28, Pull = 29, Bye = 30, HangIdle = 31, HangMove = 32, HangTurn = 33, HangClimb = 34,
	Hidden = 35, Bump = 36, SkateIdle = 37, SkateRide = 38, SkateTurn = 39, SkateJump = 40, SkateAir = 41, SkateTake = 42, SkateDrop = 43,
	PhewWater = 44, PhewPush = 45, PlaceBomb = 46, Shrug = 47, Scared = 48, EatLollipop = 49, TankIdle = 50, TankDrive = 51, TankTurn = 52, TankFire = 53,
	Glued = 54, Drink = 55, Charge = 56, Electrocuted = 57, HelicopterFire = 58, AirTurn = 59, WalkStop = 60, Landing = 61, LandBounce = 62,
	Mock = 63, MockBack = 64, PhewHang = 65, Balloon = 66, HoverIdle = 67, HoverDrive = 68, HoverTurn = 69,
	CrushedIdle = 72, CrushedWalk = 73, Teleport = 74, DeadAngel = 75, DeadLava = 76, DeadSaw = 77, Dead5 = 78, Dead6 = 79, Dead7 = 80, Dead8 = 81,
	Switch = 82, MockCreature = 83,
};

constexpr bool is_death(Action a)
{
	return a == Action::BlownUp || (a >= Action::DeadAngel && a <= Action::Dead8);
}

// How Blupi gets around. Always exactly one of these.
enum class Mode { OnFoot, Helicopter, Hovercraft, Jeep, Tank, Skateboard, Swimming, Surfacing, Hanging, Balloon, Crushed };

constexpr bool flies(Mode m) { return one_of(m, Mode::Helicopter, Mode::Hovercraft); }
constexpr bool drives(Mode m) { return one_of(m, Mode::Jeep, Mode::Tank); }
constexpr bool transformed(Mode m) { return one_of(m, Mode::Balloon, Mode::Crushed); }
constexpr bool in_water(Mode m) { return one_of(m, Mode::Swimming, Mode::Surfacing); }
constexpr bool rides(Mode m) { return flies(m) || drives(m) || m == Mode::Skateboard; }
// Moved by something other than his own hands and feet.
constexpr bool out_of_body(Mode m) { return rides(m) || transformed(m); }

// The magic that works for a while. The numbers are used on the network.
enum class Power { None = 0, Shield = 1, Lollipop = 2, Cloud = 3, Invisible = 4 };

enum class DoorKey { Red = 0, Green = 1, Blue = 2 };

struct Gauge {
	bool visible = false;
	int style = 0;
	int level = 0;

	void set_level(int l) { level = l < 0 ? 0 : l > 100 ? 100 : l; }
	friend bool operator==(const Gauge&, const Gauge&) = default;
};

inline constexpr Point kNowhere{ -1, 0 };

struct Player {
	Point position;
	Facing facing = Facing::Right;
	Action action = Action::Stand;
	int action_time = 0;
	Point velocity;
	int sprite = 0;
	Atlas atlas = Atlas::Blupi;
	bool in_front = false;                  // Drawn over everything.

	Mode mode = Mode::OnFoot;
	bool in_control = true;                 // The keys work.
	bool airborne = false;
	bool in_wind = false;
	bool bumped_head = false;

	int lift = kNobody;                     // The lift he stands on, and how it moved in this tick.
	Point lift_motion;

	Power power = Power::None;
	bool inverted = false;
	int power_time = 0;                     // Shared by powers, inversion and transformations.
	Point trail_position;

	int glue_ammo = 0;
	int bombs = 0;
	int dynamite = 0;
	int door_keys = 0;                      // Bit per DoorKey.
	int air = 0;                            // For breathing under water.

	Point left_vehicle_at = kNowhere;       // Must walk away from here before he can get in again; x = -1: free.
	int bar_pause = 0;                      // Pauses in ticks before he can do it again.
	int lift_pause = 0;
	int fire_pause = 0;
	int mock_pause = 0;

	Action pending_gesture = Action::None;  // Shown when he stands still again...
	int pending_time = 0;                   // ...if it did not take too long.

	bool restart_at_safe_place = false;
	Point safe_place;
	std::array<Point, 10> safe_trail{};     // The last safe places, oldest first.
	int safe_trail_length = 0;

	bool has(Power p) const { return power == p; }
	bool has_key(DoorKey k) const { return (door_keys & 1 << static_cast<int>(k)) != 0; }
	void start(Action a, int time = 0) { action = a; action_time = time; }
	void stand_in_control() { start(Action::Stand); in_control = true; }
	bool on_lift() const { return lift != kNobody; }
	bool faces_left() const { return facing == Facing::Left; }
	bool free_to_board() const { return left_vehicle_at.x == -1; }

	void remember_safe_place(Point p);
};

} // namespace blupi
