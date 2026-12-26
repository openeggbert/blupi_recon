// What players tell each other before a common mission starts. The bytes are
// those of the original, so that old and new games can meet.
#pragma once

#include "core/binary.h"
#include "core/units.h"

#include <array>
#include <cstdint>
#include <optional>
#include <string>
#include <variant>

namespace blupi {

struct LobbyPlayer {
	bool present = false, ready = false;
	std::uint32_t id = 0;
	int team = 0;
	std::string name;
};

struct Lobby {
	int mission = 1;
	std::array<LobbyPlayer, kTeams> players;

	LobbyPlayer* find(std::uint32_t id);
	int index_of(std::uint32_t id) const;       // -1: not here.
	bool all_ready() const;                     // And at least two of them.
};

struct CloseMessage {};
struct JoinMessage { std::uint32_t id; std::string name; };
struct LeaveMessage { std::uint32_t id; bool host; };
struct TeamMessage { std::uint32_t id; int team; };
struct ReadyMessage { std::uint32_t id; bool ready; };
struct StartMessage {};
struct ChatMessage { std::uint32_t id; std::string text; };

using LobbyMessage = std::variant<CloseMessage, JoinMessage, LeaveMessage, Lobby, TeamMessage, ReadyMessage, StartMessage, ChatMessage>;

Bytes encode(const LobbyMessage& m);
std::optional<LobbyMessage> decode_lobby_message(std::span<const std::uint8_t> bytes);

} // namespace blupi
