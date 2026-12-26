// Which game and edition a comparison is about: EDITION is a name of
// Edition::named(), and GAME_DATA the folder where that game is installed.
#pragma once

#include "editor/editor_data.h"
#include "game/edition.h"

#include <algorithm>
#include <cctype>
#include <filesystem>

inline const blupi::Edition& edition_of_test()
{
	static const blupi::Edition edition = blupi::Edition::named(EDITION).value();
	return edition;
}
inline const blupi::GameData& game_data() { return edition_of_test().data(); }
inline const blupi::EditorData& editor_data() { return edition_of_test().first_game ? blupi::EditorData::sb1() : blupi::EditorData::sb2(); }

// The folder with the missions, however its name is written.
inline std::filesystem::path missions_folder()
{
	for (const auto& e : std::filesystem::directory_iterator(GAME_DATA)) {
		std::string name = e.path().filename().string();
		std::ranges::transform(name, name.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
		if (name == "data") return e.path();
	}
	return GAME_DATA;
}
