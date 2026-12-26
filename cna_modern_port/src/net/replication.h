// What one player's game tells the others about its world.
#pragma once

#include "core/geometry.h"
#include "data/game_data.h"
#include "player/player.h"

#include <array>
#include <cstdint>

namespace blupi {

struct WorldEvent {
	enum class Kind : std::int8_t {
		EntityStarted = 20, EntityRemoved = 21, TileChanged = 30, SoundPlayed = 40, SoundStopped = 41,
		LiftLeavesStart = 50, LiftLeavesEnd = 51, CloudTaken = 60,
	};
	Kind kind{};
	std::int8_t speed = 0;
	std::int16_t x = 0, y = 0;
	std::int16_t value = 0;

	friend bool operator==(const WorldEvent&, const WorldEvent&) = default;
};

// What the other players are told about this one.
enum class PlayerNews { Died, Lost, LeftAlone };

// A short queue; what does not fit is lost, as it always was.
class WorldEventQueue {
public:
	static constexpr int kCapacity = 20;

	void clear() { count_ = in_ = out_ = 0; }
	bool push(const WorldEvent& e)
	{
		if (count_ == kCapacity) return false;
		events_[static_cast<std::size_t>(in_)] = e;
		in_ = (in_ + 1) % kCapacity;
		++count_;
		return true;
	}
	bool pop(WorldEvent& e)
	{
		if (count_ == 0) return false;
		e = events_[static_cast<std::size_t>(out_)];
		out_ = (out_ + 1) % kCapacity;
		--count_;
		return true;
	}
	bool empty() const { return count_ == 0; }
	int count() const { return count_; }

private:
	std::array<WorldEvent, kCapacity> events_{};
	int count_ = 0, in_ = 0, out_ = 0;
};

// Another player, as last heard of.
struct RemotePlayer {
	bool present = false;
	int team = 0;
	Point position, previous_position, velocity;
	int sprite = kNoSprite;
	Atlas atlas = Atlas::None;
	Power power = Power::None;
	int lift = kNobody;
	int time = 0, previous_time = 0, ticks_since_packet = 0;
	Point packet_position;                  // Where the last packet said it was; `position` goes on from there.

	bool visible() const { return sprite != kNoSprite; }
};

} // namespace blupi
