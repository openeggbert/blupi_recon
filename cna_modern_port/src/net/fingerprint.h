// What two games must have in common to play together: the same game, the
// same edition and the same missions for several players. The number is made
// as the SDL and CNA ports of the original make it, so that they agree.
#pragma once

#include "data/game_data.h"
#include "game/storage.h"

#include <cstdint>
#include <string>

namespace blupi {

// `family`: "eggbert" or "blupi".
inline std::uint64_t content_fingerprint(Storage& storage, const Rules& rules, const std::string& family)
{
	std::uint64_t hash = 1469598103934665603ULL;
	const auto mix = [&](const std::uint8_t* bytes, std::size_t size) {
		for (std::size_t i = 0; i < size; ++i) {
			hash ^= bytes[i];
			hash *= 1099511628211ULL;
		}
	};
	const std::string game = std::string(rules.folder) + "/" + family;
	mix(reinterpret_cast<const std::uint8_t*>(game.c_str()), game.size() + 1);
	for (int mission = rules.network_missions + 1; mission <= rules.network_missions + rules.network_mission_count; ++mission) {
		const auto file = storage.read(Folder::Game, file_name::mission(mission));
		if (file) mix(file->data(), file->size());
		std::uint8_t size[8];
		const std::uint64_t n = file ? file->size() : 0;
		for (int i = 0; i < 8; ++i) size[i] = static_cast<std::uint8_t>(n >> (8 * i));
		mix(size, sizeof(size));
	}
	return hash;
}

} // namespace blupi
