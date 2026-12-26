// One of the eight players: name, progress and settings (infoNNN.blp).
#pragma once

#include "core/binary.h"

#include <array>
#include <cstdint>
#include <optional>
#include <string>

namespace blupi {

struct PlayerProfile {
	std::string name;
	int mission = 1, own_mission = 1, network_mission = 1;      // The last played of each kind.
	int lives = 3;
	int speed = 1;
	int sound_volume = 20, music_volume = 10;                   // 0 to 20.
	bool movies = true, info_button = true;
	bool edits_official_missions = false;
	std::array<std::uint8_t, 200> doors = all_closed();         // 1 = closed.

	int open_doors() const;
	static constexpr std::array<std::uint8_t, 200> all_closed() { std::array<std::uint8_t, 200> d{}; d.fill(1); return d; }
};

inline constexpr int kMaxVolume = 20;

// The first game kept its hundred doors otherwise in the same file.
std::optional<PlayerProfile> load_player(std::span<const std::uint8_t> file, bool first_game = false);
Bytes save_player(const PlayerProfile& p, bool first_game = false);

} // namespace blupi
