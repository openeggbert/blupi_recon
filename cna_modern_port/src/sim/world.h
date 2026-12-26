// The whole state of one mission being played or built, and the tick that
// moves it on. No graphics, no audio, no files, no clock: the same start and
// the same keys always give the same world.
#pragma once

#include "core/enum_set.h"
#include "core/geometry.h"
#include "core/random.h"
#include "core/sound.h"
#include "core/units.h"
#include "data/game_data.h"
#include "entity/entity.h"
#include "net/replication.h"
#include "player/player.h"
#include "world/tile_map.h"

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace blupi {

enum class Key { Left, Right, Up, Down, Jump, Fire };
using Keys = EnumSet<Key>;
Keys mirrored(Keys k);                      // Left and right exchanged.

// Playing a mission, trying out one's own, or building one.
enum class Stage { Play, PlayTest, Build };

enum class Shake { None = 0, Blast = 1, HeavyBlast = 2, Balloon = 5 };

struct StartPlace {
	Point position;
	Facing facing = Facing::Right;
};

struct MissionInfo {
	Point size{ kMapSize, kMapSize };       // 0 = only one screen in that direction.
	int music = 1;
	int region = 2;                         // The background picture.
	std::string title;
	std::array<StartPlace, kTeams> starts{};

	Rect view_limits() const { return { 0, 0, size.x == 0 ? 0 : kMapPixels - kViewWidth, size.y == 0 ? 0 : kMapPixels - kViewHeight }; }
};

struct Camera {
	Point position;                         // The top left corner of the view.
	Point target;                           // Slowly follows Blupi.
	Point look;                             // Looking up or down.
	Shake shake = Shake::None;
	int shake_time = 0;
	Point shaken;                           // The position of this frame, with the shaking.
};

// An icon flying across the screen: a treasure to its counter, a life to Blupi.
// Its effect comes when it lands.
enum class Cargo { None, Life, Egg, Treasure, RedKey, GreenKey, BlueKey, UsedRedKey, UsedGreenKey, UsedBlueKey, Bomb, Dynamite, Ammo, Angel, Ghost };

struct Flight {
	Cargo cargo = Cargo::None;
	int sprite = kNoSprite;
	Atlas atlas = Atlas::None;
	int time = 0, duration = 0;
	Point start, end;                       // In the view.

	bool active() const { return cargo != Cargo::None; }
	Point position() const;
	bool visible() const { return active() && (cargo != Cargo::Ghost || time > kGhostDelay); }
	static constexpr int kGhostDelay = 30;  // Blupi burns before his ghost rises.
};

enum class Outcome {
	Running = 0, Lost = -1, GameWon = -2,   // Positive: the number of the next mission.
};

struct Progress {
	int mission = 0;
	bool custom_mission = false;
	int lives = 3;
	int treasures = 0, total_treasures = 1;
	bool found_golden_key = false;
	int goal_pause = 0;                     // Ticks until touching the goal counts again.
	int outcome = 0;                        // See Outcome.
	std::array<std::uint8_t, 200> doors{};  // 1 = closed.
};

struct Cheats {
	bool all_doors_open = false;
	bool invincible = false;
	bool show_secrets = false;
};

// Which engines are running (they sound until stopped).
struct Engines {
	bool helicopter_high = false, helicopter_low = false, jeep_high = false, jeep_low = false;
	friend bool operator==(const Engines&, const Engines&) = default;
};

struct Multiplayer {
	bool active = false;
	bool host = true;
	int team = 0;
	bool predict_moves = true, pack_moves = false;
	std::array<RemotePlayer, kTeams> players{};
	WorldEventQueue outbox;
	std::vector<PlayerNews> news;           // Since the last clear.
	Point told_position;                    // What the others were last told of Blupi.
	int told_sprite = kNoSprite;
};

struct World {
	explicit World(const GameData& d = GameData::sb2());

	const GameData& data;
	Random random{ 1 };
	int time = 0;
	Stage stage = Stage::Play;
	bool paused = false;
	bool played_with_pad = false;           // The hints speak of the game pad. Kept in saved games.
	Keys keys, previous_keys;

	MissionInfo mission;
	TileMap tiles;
	EntityStore entities;
	std::vector<int> crates;                // Slots of the crates, in slot order.
	std::vector<int> crate_stack;           // The crates that move together.
	CellMarks ball_path, travel_path;       // Dangerous cells.

	Player player;
	Gauge air_gauge{ false, 1, 0 }, power_gauge{ false, 3, 0 };
	Camera camera;
	Flight flight;
	Progress progress;
	Cheats cheats;
	Engines engines;
	Multiplayer net;
	SoundEvents sounds;                     // Everything heard since the last clear.
	std::vector<std::string> notices;       // At most four lines at the top of the screen.
	int notice_time = 0;
	int blocking_tile = tile::kNone;        // What the last collision test ran into.

	// --- A mission from start to end
	void clear();                           // The tiny default mission of the editor.
	void new_game();                        // Three lives, all doors closed.
	void prepare_play(bool test);
	void prepare_build();
	void change_stage(Stage s);

	// --- One tick: step(); draw the scene; finish_frame().
	void set_keys(Keys k);
	void step();
	void begin_frame();                     // Shakes the camera (part of step()).
	void finish_frame();                    // What the drawn picture sets off; the clock.

	// --- What everything in the world can do
	// Creates something. `speed` makes it fly until the next wall: right > 0 > left;
	// beyond 50 down, beyond -50 up.
	bool spawn(EntityKind kind, Point p, int speed = 0, bool tell_others = true);
	bool destroy(EntityKind kind, Point p, bool tell_others = true);
	void set_tile(Point p, int t, bool tell_others = true);     // By a pixel of the world.
	void shake(Shake s) { camera.shake = s; camera.shake_time = 0; }
	void shake_a_little() { if (data.rules.all_blasts_shake) shake(Shake::Blast); }
	void explode(EntityKind explosion, Point p, Shake s);       // Around a 60 x 60 body at p.

	void play(Sound s, Point p, bool loop = false);
	void play_at_view(Sound s, Point view_position) { sounds.push_back({ SoundEvent::Kind::Play, s, view_position }); }
	void stop(Sound s);
	void stop_engines();                    // For good: Blupi has left the vehicle.
	void silence_engines();                 // Only while the mission is not shown.
	void resume_engines();
	void notify(const std::string& text);

	bool building() const { return stage == Stage::Build; }
	bool in_training() const { return stage == Stage::Play && progress.mission == 10 && !progress.custom_mission; }
	Point allowed_in_training(Point p) const;       // Blupi may not run past what he has to learn.
	static constexpr int blast_width() { return 2 * kCell; }
	Atlas player_atlas() const;             // Blupi's colours in this team.
	int bomb_icon() const { return net.active ? 108 + net.team : 108; }
	Point view_around(Point p) const;       // Where the camera would be for this target.
	void update_engine_sounds(Point p);

	Point to_view(Point p) const { return p - camera.position; }

private:
	void step_notices();
	void scroll_editor();
};

} // namespace blupi
