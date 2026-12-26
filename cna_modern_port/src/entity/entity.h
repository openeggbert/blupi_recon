// Everything on the map that is not a tile and not Blupi.
#pragma once

#include "core/geometry.h"
#include "core/one_of.h"
#include "data/game_data.h"

#include <array>
#include <cstdint>
#include <span>

namespace blupi {

// The numbers are used in mission files.
enum class EntityKind : std::int16_t {
	None = 0, Lift = 1, FloorBomb = 2, CeilingBomb = 3, Bulldozer = 4, Treasure = 5, Egg = 6, Goal = 7,
	Explosion = 8, ExplosionVehicle = 9, ExplosionAnimal = 10, ExplosionFan = 11, Crate = 12, Helicopter = 13, Splash = 14, Bubbles = 15,
	MovingBomb = 16, Fish = 17, Tomatoes = 18, Jeep = 19, Bird = 20, GoldenKey = 21, OpeningDoor = 22, GlueBall = 23, Skateboard = 24,
	Shield = 25, Lollipop = 26, MagicTrail = 27, Tank = 28, GlueAmmo = 29, InvisibilityDrink = 30, Charger = 31,
	HelicopterEnemy = 32, TankEnemy = 33, GluedEnemy = 34, SmallSplash = 35, Exhaust = 36, VanishingEnemy = 37, ElectrocutedEnemy = 38,
	TreasureTrail = 39, Inverter = 40, InverterStart = 41, InverterStop = 42, InverterSpin = 43, Wasp = 44, Hovercraft = 46,
	ConveyorRight = 47, ConveyorLeft = 48, RedKey = 49, GreenKey = 50, BlueKey = 51, CollapsingBridge = 52, Tentacle = 53, SlimeCreature = 54,
	Dynamite = 55, LitDynamite = 56, ShieldTrail = 57, InvisibilityTrail = 58,
	ExplosionTransform = 90, ExplosionBalloon = 91, ExplosionTeleport = 92, ExplosionSpark = 93, Explosion9 = 94, Explosion10 = 95,
	HomingBombAsleep = 96, HomingBombAwake = 97, GlueSplash1 = 98, GlueSplash2 = 99, GlueSplash3 = 100,
	PlayerBomb1 = 200, PlayerBomb2 = 201, PlayerBomb3 = 202, PlayerBomb4 = 203,
};

constexpr bool is_lift(EntityKind k) { return one_of(k, EntityKind::Lift, EntityKind::ConveyorRight, EntityKind::ConveyorLeft); }
constexpr bool is_player_bomb(EntityKind k) { return k >= EntityKind::PlayerBomb1 && k <= EntityKind::PlayerBomb4; }
constexpr EntityKind player_bomb_of(int team) { return static_cast<EntityKind>(static_cast<int>(EntityKind::PlayerBomb1) + team); }

// Where an entity is on its way between two places.
enum class Leg : std::int16_t { WaitAtStart = 1, Advance = 2, WaitAtEnd = 3, Return = 4 };

struct Entity {
	EntityKind kind = EntityKind::None;
	std::int16_t advance_ticks = 0, return_ticks = 0;            // Duration of the way there and back.
	std::int16_t wait_at_start = 0, wait_at_end = 0;
	Point start, end, position;
	Leg leg{};
	std::int16_t leg_time = 0;
	std::int16_t clip_time = 0;
	Atlas atlas = Atlas::None;
	std::int16_t sprite = 0;
	std::array<std::int16_t, 2> unused_in_file{};                // Kept, so that a mission is saved as it was read.

	bool alive() const { return kind != EntityKind::None; }
	void remove() { kind = EntityKind::None; }
	bool travels() const { return start != end; }
	void stay_at(Point p) { start = end = position = p; }
	void rewind() { position = start; leg = Leg::WaitAtStart; leg_time = 0; clip_time = 0; }
};

inline constexpr int kMaxEntities = 200;
inline constexpr int kNobody = -1;

// A fixed number of slots. The order of the slots is part of the rules: it
// decides who moves first, who is hit first and who is drawn on top.
class EntityStore {
public:
	Entity& operator[](int i) { return slots_[static_cast<std::size_t>(i)]; }
	const Entity& operator[](int i) const { return slots_[static_cast<std::size_t>(i)]; }
	auto begin() { return slots_.begin(); }
	auto end() { return slots_.end(); }
	auto begin() const { return slots_.begin(); }
	auto end() const { return slots_.end(); }
	static constexpr int size() { return kMaxEntities; }

	void clear() { slots_.fill({}); }

	// The first free slot, emptied; kNobody when all are taken.
	int allocate();
	// The first entity of a kind at exactly this place. Glue balls are looked for
	// around it, because they move fast.
	int find(EntityKind kind, Point position) const;
	int find_any(Point position) const;
	// Bombs first, then crates, then the rest.
	void sort_for_play();
	// Removes everything that starts or ends in a cell; tells what it was last.
	EntityKind remove_in_cell(Point cell);

private:
	std::array<Entity, kMaxEntities> slots_{};
};

} // namespace blupi
