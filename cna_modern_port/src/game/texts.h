// The words of the game in one language. The numbers are those of the original.
#pragma once

#include "data/game_data.h"

#include <map>
#include <string>

namespace blupi {

class Texts {
public:
	// "eggbert-en", "blupi-fr", ... : a file of data/<game>/texts.
	Texts(const std::string& game, const std::string& pack);
	Texts() = default;                  // No words at all.

	const std::string& operator[](int id) const;
	const std::string& language() const { return language_; }     // "English"
	const std::string& code() const { return code_; }             // "en"
	// The font with the letters that only this language has.
	Font with_own_letters(Font font) const;

	// Text with its numbers and names put in: fill(kMissionNumber, 5).
	template <class... Args> std::string fill(int id, const Args&... args) const
	{
		std::string s = (*this)[id];
		std::size_t at = 0;
		(put(s, at, args), ...);
		return s;
	}

private:
	static void put(std::string& s, std::size_t& at, int value) { put(s, at, std::to_string(value)); }
	static void put(std::string& s, std::size_t& at, const std::string& value);     // Into the next %.

	std::string language_, code_;
	std::map<int, std::string> texts_;
	std::map<int, Font::Character> letters_;
};

// The numbers of the texts that the screens write themselves. Those of labels
// and buttons are in screens.json.
namespace text_id {
inline constexpr int kYes = 158, kNo = 159, kNotInThisEdition = 289;
inline constexpr int kPause = 125, kRecording = 213, kDemo = 214;
inline constexpr int kPlayerName = 167, kFreePlayer = 168, kOneDoorOpen = 169, kDoorsOpen = 170;
inline constexpr int kNoName = 187, kDeleteMission = 184, kMissionNumber = 189, kMissionFileName = 191;
inline constexpr int kHelpKeys = 600, kHelpLines = 8;               // Three texts a line: key, pad button, what it does.
inline constexpr int kFreeSlot = 272, kGameSaved = 288;
inline constexpr int kSavedCustom = 273, kSavedWorld = 274, kSavedLast = 284, kSavedOther = 285;
inline constexpr int kLobbyMission = 255;
inline constexpr int kPlayerLeft = 257, kPlayerLost = 258, kLivesLeft = 259, kOneLifeLeft = 260, kNoLifeLeft = 261;
inline constexpr int kWon = 3000, kLost = 3100, kEndings = 5;       // One of five, by the mission.
}

} // namespace blupi
