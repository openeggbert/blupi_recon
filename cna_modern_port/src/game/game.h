// The whole game without a window: screens, players, missions, demos. Feed it
// keys, the mouse and 20 ticks a second; it says what to draw and to play.
#pragma once

#include "editor/editor.h"
#include "game/cheat_words.h"
#include "game/demo.h"
#include "game/edition.h"
#include "game/input.h"
#include "game/music.h"
#include "game/player_profile.h"
#include "game/screen_layout.h"
#include "game/storage.h"
#include "game/texts.h"
#include "net/connection.h"
#include "net/lobby.h"
#include "render/scene.h"
#include "sim/world.h"

#include <array>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace blupi {

class Screen;

// A world drawn for the small picture of a mission.
struct MapPicture {
	DrawList scene;
	int region = 0;                         // Which background it has.
	std::string background() const;
};

enum class MissionKind { Story, Custom, Network };
enum class Cursor { Arrow, Hand, Hidden };

class Game {
public:
	Game(const Edition& edition, Texts texts, Storage& storage, Connection& connection);
	~Game();

	// --- What happens
	void key_down(KeyCode k);
	void key_up(KeyCode k);
	void type(char c);                              // A letter in Windows-1252.
	void mouse_down(const MouseState& m);          // The mouse in the picture, which may be wide.
	void mouse_move(const MouseState& m);
	void mouse_up(const MouseState& m);
	void set_pads(std::vector<std::string> names);  // The game pads there are.
	void set_pad(std::optional<GamePad> pad) { pad_ = pad; }        // The state of the chosen one.
	void tick();                                    // 20 times a second.

	// --- What to show and to play
	// `part`: how far the time is from the last tick to the next, 0 to 1, for
	// motion smoother than 20 pictures a second; 1 shows the ticks as they are.
	void draw(DrawList& out, float part = 1) const;
	// How wide the picture is. From 640 on; a wider one shows more of the
	// world at both sides, and everything else in its middle.
	void set_picture_width(int width);
	int picture_width() const { return picture_width_; }
	std::string background() const;                 // The name of the picture for Atlas::Background.
	const MapPicture* map() const { return map_.get(); }
	const std::shared_ptr<const MapPicture>& map_shared() const { return map_; }       // The same one until it is drawn anew.
	const World* shown_world() const { return shown_ ? &*shown_ : nullptr; }
	SoundEvents take_sounds();
	const MusicState& music() const { return music_; }
	Cursor cursor() const;
	ScreenId screen() const { return screen_id_; }
	bool over() const { return over_; }
	std::function<bool(const std::string&)> start_movie;    // Of the installed game; false: there is none. Without this no film is shown.
	const std::optional<std::string>& movie() const { return movie_; }      // Being shown now; at its end:
	void movie_finished();

	// --- For the screens
	void open(ScreenId to);                         // Leaves this screen, does what the change demands.
	void play_again() { screen_id_ = ScreenId::Play; open(ScreenId::Play); }
	void quit() { over_ = true; }

	World world;
	Editor editor;
	std::array<int, 11> chosen_tools{};             // In every group, and the group itself.
	int chosen_group = 0;

	const Edition edition;
	const Texts texts;
	Storage& storage;

	int player_number = 1;
	PlayerProfile player;
	bool load_player(int number);
	void save_player();
	void remove_player();

	MissionKind kind = MissionKind::Story;
	int mission_number() const;                     // As in the file names: network missions from 201 on.
	int& number_in_kind();
	std::string own_mission_file() const;           // Of the mission being built.
	std::optional<Bytes> read_own_mission();
	bool mission_found = false;                     // The last mission asked for exists.
	bool load_official(int number);

	int last_slot = -1;                             // Of the saved games.
	std::optional<Bytes> read_saved_game(int slot) { return storage.read(Folder::User, file_name::saved_game(player_number, slot)); }
	bool save_to(int slot);
	bool load_from(int slot);

	void make_map(World& w, bool from_start);       // Of what is around Blupi.
	void make_lobby_map();

	// Backgrounds and things exist with 256 colours and with 65 000.
	bool true_backgrounds = true, true_scenery = true;
	int input_device = 0;                           // 0 = keyboard, then the pads.
	const std::vector<std::string>& pads() const { return pads_; }

	Keys keys() const { return keys_; }
	MouseState mouse() const { return mouse_; }
	int world_shift() const;                        // From a place in the middle part of the picture to the same place in the view of the world.
	const Font& font() const { return font_; }
	void play_sound(Sound s, Point p) { world.play_at_view(s, p); }
	MusicState music_;

	bool start_demo(int number);
	bool demo_playing() const { return demo_playing_; }
	bool recording() const { return recording_.has_value(); }
	bool typing() const;                            // Something is being written on this screen.

	Connection& connection;
	std::vector<std::string> sessions;              // Found last.
	Lobby lobby;
	void start_network_mission();
	void abandon_network_mission();                 // Tells the others.
	void leave_network();

private:
	std::optional<Bytes> read_official(int number);
	void run(const Command& c);
	void update();
	void step_world();
	void after_play();
	void stop_demo();
	void demo_step();
	void start_recording();
	void stop_recording();
	void record_keys();
	void set_keys(Keys k);
	void read_pad();
	void cheat_typed(const std::variant<GameCheat, Cheat>& c);
	bool in_play() const { return screen_id_ == ScreenId::Play || screen_id_ == ScreenId::PlayTest; }
	bool shows_world() const { return in_play() || screen_id_ == ScreenId::Build; }
	std::string cheats_in_words() const;
	void update_tip(Point p);

	ScreenId screen_id_ = ScreenId::Title;
	std::unique_ptr<Screen> screen_;
	std::vector<std::unique_ptr<Screen>> left_;     // Screens left while they were still working.
	std::vector<Command> commands_;                 // Of the buttons released by this event.
	std::optional<World> shown_;                    // The world of the last tick, as drawn.
	SceneOptions shown_options_;
	int picture_width_ = kViewWidth;
	int margin(float camera_x) const;               // How much more than the view is seen at its left.
	MouseState in_middle(MouseState m) const;
	Placement place_, place_before_;                // Of the last tick and of the one before.
	std::array<EntityKind, kMaxEntities> kinds_before_{};
	std::shared_ptr<const MapPicture> map_;
	std::optional<std::string> movie_;
	bool over_ = false;

	bool player_known_ = true;                      // False after its files were removed.
	Keys keys_;
	MouseState mouse_;
	std::optional<GamePad> pad_;
	std::vector<std::string> pads_;
	CheatListener cheats_;
	Font font_;

	struct Tip { int text; Point position; bool locked = false; };
	std::optional<Tip> tip_;

	bool demo_playing_ = false;
	DemoRecording demo_;
	std::size_t demo_next_ = 0;
	int demo_number_ = 0;
	int demo_tick_ = 0;                             // On the title: until a demo starts by itself.
	std::optional<DemoRecording> recording_;
};

} // namespace blupi
