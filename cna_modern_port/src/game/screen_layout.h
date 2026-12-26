// The menus as data: which picture, which buttons, and what they do.
#pragma once

#include "core/geometry.h"
#include "data/game_data.h"
#include "editor/editor_data.h"

#include <map>
#include <optional>
#include <string>
#include <variant>
#include <vector>

namespace blupi {

enum class ScreenId {
	Intro1, Intro2, Title, Players, PlayerName, ClearPlayer, LoadGame, Settings,
	Connections, Sessions, NewSession, Lobby,
	Play, Stop, Help, SettingsInPlay, SaveGame, LoadGameInPlay,
	PlayMovie, WinMovie, WinMovieCustom, WinMovieNetwork,
	Lost, LostCustom, LostNetwork, Won, WonCustom, WonNetwork,
	MissionInfo, MissionName, ClearMission, Music, Background, ExportMission, ImportMission, Build, PlayTest,
	Goodbye,
};

// What a button can do besides opening a screen. Each screen knows its own.
enum class Act {
	Confirm, Cancel, Choose, Previous, Next, PageUp, PageDown,
	PlayStory, CustomMissions, Demo, LeaveMission,
	SoundQuieter, SoundLouder, MusicQuieter, MusicLouder, FilmsOff, FilmsOn,
	Backgrounds256, BackgroundsTrue, Scenery256, SceneryTrue,
	Size, ChooseTool,
	NewSession, Refresh, Start, Ready, Send,
};

struct Command {
	std::variant<ScreenId, Act> what;
	int index = 0;                      // Which one, for Choose, Size, ChooseTool, Ready.

	friend bool operator==(const Command&, const Command&) = default;
};

struct ButtonFace {
	int sprite = kNoSprite;             // Of the button picture.
	int tip = 0;                        // A text; 0 = none.
};

struct ButtonLayout {
	Command command;
	Point position;
	std::vector<ButtonFace> faces;      // More than one: a menu that opens to the right.
	bool face_when_disabled = false;    // The first game drew it all the same.
	bool locked = false;                // Not in this edition.
};

struct Label {
	int text = 0;
	Point position;                     // The top left, or with `centred` the top middle.
	bool centred = false, gold = false;
};

struct ScreenLayout {
	std::string picture;                // Empty: the world is the picture.
	std::vector<Label> labels;
	std::vector<ButtonLayout> buttons;
	std::optional<Command> escape, enter;
	std::map<std::string, Point> places;        // Of what the screen writes itself, by name.
};

class ScreenLayouts {
public:
	static const ScreenLayouts& sb2();
	static const ScreenLayouts& sb1(Release release = Release::Full);       // Of the first game.
	static const ScreenLayouts& of_rules(const Rules& r) { return r.second_game ? sb2() : sb1(r.release); }
	const ScreenLayout& of(ScreenId id) const { return layouts_[static_cast<std::size_t>(id)]; }

private:
	ScreenLayouts(const std::vector<std::string>& directories, const EditorData& editor);
	std::vector<ScreenLayout> layouts_;
};

} // namespace blupi
