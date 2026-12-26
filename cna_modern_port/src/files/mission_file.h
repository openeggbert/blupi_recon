// Missions (worldNNN.blp, uNNN-NNN.blp) and saved games (sNNN-NNN.blp), in the
// original formats.
#pragma once

#include "core/binary.h"
#include "sim/world.h"

#include <optional>

namespace blupi {

// Loads a mission into the world, ready for prepare_play() or prepare_build().
// A broken file leaves the tiny default mission: false. So does one that a
// locked edition does not take as the mission of this number.
bool load_mission(World& w, std::span<const std::uint8_t> file, int number = 999);
Bytes save_mission(const World& w);

// A game stopped in the middle, with everything that moves. The stage it was
// saved in is not needed again: false means the file cannot be used.
bool load_game(World& w, std::span<const std::uint8_t> file);
Bytes save_game(const World& w);

// For the list of saved games.
struct SavedGameSummary {
	int mission = 0;
	bool custom_mission = false;
	int open_doors = 0;
	int lives = 0, treasures = 0, total_treasures = 0;
};
std::optional<SavedGameSummary> read_summary(std::span<const std::uint8_t> file, const GameData& data = GameData::sb2());

} // namespace blupi
