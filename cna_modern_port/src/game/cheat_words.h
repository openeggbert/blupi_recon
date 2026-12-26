// The words that can be typed at any time.
#pragma once

#include "game/input.h"
#include "sim/cheats.h"

#include <optional>
#include <string_view>
#include <variant>

namespace blupi {

// Cheats of the whole game; those of the world are in sim/cheats.h.
enum class GameCheat { OfficialMissions, AllDoors, Invincible, MoreLives, FewerLives, ShowSecrets, PackMoves, NetworkLog, PlainMoves };

struct CheatWord {
	std::string_view typed;
	std::variant<GameCheat, Cheat> cheat;
};

class CheatListener {
public:
	// The first game did not know the last three words.
	explicit CheatListener(bool first_game = false) : first_game_(first_game) {}
	// Reports a word when its last letter has been typed. `used`: the letter
	// belongs to a word and does nothing else.
	std::optional<std::variant<GameCheat, Cheat>> letter(char c, bool& used);
	void forget() { word_ = nullptr; }

private:
	bool first_game_;
	const CheatWord* word_ = nullptr;
	std::size_t typed_ = 0;
};

} // namespace blupi
