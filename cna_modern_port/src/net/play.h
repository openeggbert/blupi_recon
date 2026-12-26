// A mission played together: what the games tell each other every tick, in
// the bytes of the original.
#pragma once

#include "core/binary.h"
#include "net/connection.h"
#include "net/lobby.h"
#include "sim/world.h"

#include <functional>
#include <optional>
#include <variant>
#include <vector>

namespace blupi {

// Where a player is and what happened in the world around him.
struct MovePacket {
	int time = 0;
	Keys keys;
	Point position;
	int sprite = 0;
	Power power = Power::None;
	Atlas atlas = Atlas::Blupi;
	int lift = kNobody;
	std::vector<WorldEvent> events;         // Five at most.

	bool guaranteed() const;                // Must arrive: something lasting changed.
};
struct AbandonPacket {};
struct LostPacket {};
struct DiedPacket { int lives_left; };
struct PausePacket { bool paused; };
using PlayPacket = std::variant<MovePacket, AbandonPacket, LostPacket, DiedPacket, PausePacket>;

Bytes encode(const PlayPacket& p);
std::optional<PlayPacket> decode_play_packet(std::span<const std::uint8_t> bytes);

// Texts with the names of players in them: "%s has left" and the like.
struct PlayTexts {
	std::function<std::string(const std::string& name)> left, lost;
	std::function<std::string(const std::string& name, int lives)> died;
};

// Once every tick, before the world moves: tells the others, hears them, and
// lets those who were silent go on as they went.
void exchange_play(World& w, Connection& c, Lobby& lobby, const PlayTexts& texts);
// After the world moved: what happened to Blupi himself.
void tell_news(World& w, Connection& c);

} // namespace blupi
