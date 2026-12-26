// The editions of the games: Speedy Blupi and Speedy Eggbert, the first and
// the second part, full games and those with parts of them locked.
#pragma once

#include "data/game_data.h"

#include <optional>
#include <string>
#include <vector>

namespace blupi {

struct Edition {
	std::string title = "Speedy Eggbert 2";
	std::string family = "eggbert";                 // Editions of one family have the same missions.
	std::string texts = "eggbert-en";               // A file of data/<game>/texts.
	std::string version = "Version 1.0";
	std::string badge = "";                            // On the title screen, below the version.
	std::string credit = "";                            // On the screen with the players.
	bool intro_screens = false;                     // Two pictures of the publisher first.
	bool goodbye_screen = false;                    // A picture before it ends.
	bool first_game = false;                        // Speedy Blupi or Speedy Eggbert, not their second parts.
	Release release = Release::Full;

	const GameData& data() const { return first_game ? GameData::sb1(release) : GameData::sb2(); }

	// By the names below; nothing for any other.
	static std::optional<Edition> named(const std::string& name);
	static const std::vector<std::string>& names();
	static Edition eggbert() { return *named("eggbert"); }
	static Edition first_blupi() { return *named("blupi1-us"); }
};

} // namespace blupi
