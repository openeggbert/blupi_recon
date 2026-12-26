// The whole state of a game at one tick, in the terms of the historical code.
// The old and the new game both fill it in; it must come out the same.
#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

#define SNAPSHOT_FIELDS(X) \
	X(seed) X(time) X(phase) X(term) X(music) X(region) X(paused) X(camera_x) X(camera_y) X(size_x) X(size_y) X(keys) X(last_keys) \
	X(x) X(y) X(safe_x) X(safe_y) X(action) X(dir) X(phase_of_action) X(speed_x) X(speed_y) X(icon) X(channel) X(vector_x) X(vector_y) X(lift) \
	X(focus) X(air) X(helico) X(over) X(jeep) X(tank) X(skate) X(nage) X(surf) X(vent) X(suspend) X(jump_aie) \
	X(shield) X(power) X(cloud) X(hide) X(invert) X(balloon) X(ecrase) X(pos_helico_x) X(pos_magic_x) X(pos_magic_y) X(restart) X(in_front) \
	X(bullet) X(cle) X(perso) X(dynamite) X(no_barre) X(time_shield) X(time_fire) X(time_no_asc) X(time_mockery) X(time_ouf) X(action_ouf) X(fifo_count) X(level) \
	X(air_hidden) X(air_type) X(air_level) X(power_hidden) X(power_type) X(power_level) \
	X(helico_high) X(helico_low) X(jeep_high) X(jeep_low) X(found_key) X(custom) X(mission) X(lives) X(treasures) X(total_treasures) X(goal_phase) \
	X(scroll_x) X(scroll_y) X(look_x) X(look_y) \
	X(voyage_icon) X(voyage_channel) X(voyage_phase) X(voyage_total) X(voyage_x1) X(voyage_y1) X(voyage_x2) X(voyage_y2) \
	X(shake) X(shake_phase) X(net_messages)

struct SoundCall {
	enum Kind { Play, Loop, Stop, Move } kind;
	int sound, x, y;
	bool operator==(const SoundCall&) const = default;
};

struct Snapshot {
	enum Field {
#define X(name) name,
		SNAPSHOT_FIELDS(X)
#undef X
		kFields
	};
	using Entity = std::array<int, 18>;
	enum EntityField { Kind, Advance, Return, WaitStart, WaitEnd, StartX, StartY, EndX, EndY, X, Y, Leg, LegTime, ClipTime, Atlas, Sprite, Unused1, Unused2 };

	std::array<int, kFields> values{};
	std::array<std::int16_t, 10000> front{}, back{};
	std::array<std::uint8_t, 1300> ball_path{}, travel_path{};
	std::array<Entity, 200> entities{};
	std::array<std::uint8_t, 200> doors{};
	std::vector<int> crates, crate_stack;
	std::vector<std::array<int, 2>> fifo;
	std::array<std::array<int, 3>, 4> starts{};
	std::string title;
	std::vector<SoundCall> sounds;
	// The other players, as last heard of: x, y, sprite, power, atlas, lift, time, speed x, speed y, ticks since.
	std::array<std::array<int, 10>, 4> others{};

	int& operator[](Field f) { return values[f]; }
	int operator[](Field f) const { return values[f]; }
	bool operator==(const Snapshot&) const = default;
};

// Drops what has no meaning: the clocks left in empty slots, and the leg of the
// way of things that never travel. The rest of an empty slot counts: a list of
// crates that is out of date still collides with it, and the editor saves it.
void forget_remains(Snapshot& s);

// Every difference in words, `old | new`; empty when both are the same.
std::vector<std::string> differences(const Snapshot& old_game, const Snapshot& new_game);
