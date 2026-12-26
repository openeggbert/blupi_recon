#include "game/screen_layout.h"

#include "data/json_reading.h"

#include <algorithm>

namespace blupi {
namespace {

template <class E> E named(const std::map<std::string, E>& names, const std::string& name)
{
	const auto it = names.find(name);
	if (it == names.end()) throw std::runtime_error("unknown name in screens.json: " + name);
	return it->second;
}

ScreenId screen_named(const std::string& name)
{
	using enum ScreenId;
	static const std::map<std::string, ScreenId> names{
		{ "intro_1", Intro1 }, { "intro_2", Intro2 }, { "title", Title }, { "players", Players }, { "player_name", PlayerName }, { "clear_player", ClearPlayer },
		{ "load_game", LoadGame }, { "settings", Settings }, { "connections", Connections }, { "sessions", Sessions }, { "new_session", NewSession }, { "lobby", Lobby },
		{ "play", Play }, { "stop", Stop }, { "help", Help }, { "settings_in_play", SettingsInPlay }, { "save_game", SaveGame }, { "load_game_in_play", LoadGameInPlay },
		{ "play_movie", PlayMovie }, { "win_movie", WinMovie }, { "win_movie_custom", WinMovieCustom }, { "win_movie_network", WinMovieNetwork },
		{ "lost", Lost }, { "lost_custom", LostCustom }, { "lost_network", LostNetwork }, { "won", Won }, { "won_custom", WonCustom }, { "won_network", WonNetwork },
		{ "mission_info", MissionInfo }, { "mission_name", MissionName }, { "clear_mission", ClearMission }, { "music", Music }, { "background", Background },
		{ "export_mission", ExportMission }, { "import_mission", ImportMission }, { "build", Build }, { "play_test", PlayTest }, { "goodbye", Goodbye },
	};
	return named(names, name);
}

Act act_named(const std::string& name)
{
	using enum Act;
	static const std::map<std::string, Act> names{
		{ "confirm", Confirm }, { "cancel", Cancel }, { "choose", Choose }, { "previous", Previous }, { "next", Next }, { "page_up", PageUp }, { "page_down", PageDown },
		{ "play_story", PlayStory }, { "custom_missions", CustomMissions }, { "demo", Demo }, { "leave_mission", LeaveMission },
		{ "sound_quieter", SoundQuieter }, { "sound_louder", SoundLouder }, { "music_quieter", MusicQuieter }, { "music_louder", MusicLouder }, { "films_off", FilmsOff }, { "films_on", FilmsOn },
		{ "backgrounds_256", Backgrounds256 }, { "backgrounds_true", BackgroundsTrue }, { "scenery_256", Scenery256 }, { "scenery_true", SceneryTrue },
		{ "size", Size }, { "new_session", NewSession }, { "refresh", Refresh }, { "start", Start }, { "ready", Ready }, { "send", Send },
	};
	return named(names, name);
}

Command command_of(const Json& j)
{
	if (j.contains("open")) return { screen_named(j["open"]) };
	return { act_named(j.at("do")), j.value("index", 0) };
}

ButtonLayout button_of(const Json& j)
{
	ButtonLayout b{ command_of(j), { j.at("at").at(0), j.at("at").at(1) }, {} };
	b.locked = j.value("locked", false);
	if (j.contains("sprite") || j.contains("tip")) b.faces.push_back({ j.value("sprite", kNoSprite), j.value("tip", 0) });
	return b;
}

Label label_of(const Json& j)
{
	const bool centred = j.contains("centre");
	const Json& p = j.at(centred ? "centre" : "at");
	return { j.at("text"), { p.at(0), p.at(1) }, centred, j.value("style", "") == "gold" };
}

void lock(ScreenLayout& layout, const Command& c)
{
	const auto it = std::ranges::find(layout.buttons, c, &ButtonLayout::command);
	if (it == layout.buttons.end()) throw std::runtime_error("screens.json: no such button to lock");
	it->locked = true;
}

// The groups of tools stand in a column on the left, before the other buttons.
void add_tools(ScreenLayout& layout, const EditorData& editor)
{
	std::vector<ButtonLayout> tools;
	for (std::size_t g = 0; g < editor.groups.size(); ++g) {
		ButtonLayout b{ { Act::ChooseTool, static_cast<int>(g) }, { 11, 11 + 42 * static_cast<int>(g) }, {} };
		for (const Tool& t : editor.groups[g].tools) b.faces.push_back({ t.button, t.tip });
		tools.push_back(std::move(b));
	}
	layout.buttons.insert(layout.buttons.begin(), tools.begin(), tools.end());
}

} // namespace

const ScreenLayouts& ScreenLayouts::sb2()
{
	static const ScreenLayouts layouts({ "sb2" }, EditorData::sb2());
	return layouts;
}

const ScreenLayouts& ScreenLayouts::sb1(Release release)
{
	static const std::map<Release, ScreenLayouts> layouts = [] {
		std::map<Release, ScreenLayouts> all;
		for (const Release r : { Release::Full, Release::June1998, Release::Demo, Release::Valueware }) all.emplace(r, ScreenLayouts(first_game_directories(r), EditorData::sb1()));
		return all;
	}();
	return layouts.at(release);
}

// What the later directories say of a screen replaces what the first one says.
ScreenLayouts::ScreenLayouts(const std::vector<std::string>& directories, const EditorData& editor)
{
	layouts_.resize(static_cast<std::size_t>(ScreenId::Goodbye) + 1);
	const auto of_name = [this](const std::string& name) -> ScreenLayout& { return layouts_[static_cast<std::size_t>(screen_named(name))]; };
	bool faces = false;
	for (const std::string& directory : directories) {
		if (directory != directories.front() && embedded_file(directory + "/screens.json").empty()) continue;
		const Json root = load_file(directory, "screens.json");
		faces = root.value("disabled_buttons_show_their_face", faces);
		for (const Json& j : root.value("screens", Json::array())) {
			ScreenLayout& layout = of_name(j.at("name"));
			layout.picture = j.value("picture", layout.picture);
			const auto list = [&]<class T>(const char* name, std::vector<T>& out, T (*read)(const Json&)) {
				if (!j.contains(name)) return;
				out.clear();
				for (const Json& item : j[name]) out.push_back(read(item));
			};
			list("labels", layout.labels, label_of);
			list("buttons", layout.buttons, button_of);
			if (j.contains("escape")) layout.escape = command_of(j["escape"]);
			if (j.contains("enter")) layout.enter = command_of(j["enter"]);
			if (j.contains("places"))
				for (const auto& [name, at] : j["places"].items()) layout.places[name] = { at.at(0), at.at(1) };
		}
		if (root.contains("locked"))
			for (const auto& [name, commands] : root["locked"].items())
				for (const Json& c : commands) lock(of_name(name), command_of(c));
	}
	add_tools(of_name("build"), editor);
	if (faces)
		for (ScreenLayout& layout : layouts_)
			for (ButtonLayout& b : layout.buttons) b.face_when_disabled = true;
}

} // namespace blupi
