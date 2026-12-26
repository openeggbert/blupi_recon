// The named, structured data of one game: how things look, how animations run
// and which tiles are solid. Loaded once from the JSON files in data/.
#pragma once

#include "core/geometry.h"
#include "core/units.h"

#include <array>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace blupi {

// A sheet of sprites. The numbers are used in mission files.
enum class Atlas : std::int16_t {
	None = 0, Object = 1, Blupi = 2, Background = 3, Button = 4, Gauge = 5, Text = 6, LittleText = 7,
	Explosion = 9, Element = 10, Blupi2 = 11, Blupi3 = 12, Blupi4 = 13, Composed = 14,
};

inline constexpr int kNoSprite = -1;

struct Clip {
	std::vector<int> frames;
	int ticks = 1;              // How long one frame stays.

	int frame(int time) const { return frames[static_cast<std::size_t>(time / ticks) % frames.size()]; }
	int length() const { return static_cast<int>(frames.size()) * ticks; }
};

// Four animations of something that walks between two places.
struct PatrolClips {
	Clip left, right, turn_left, turn_right;
};

struct EntityLook {
	std::string name;
	Atlas atlas = Atlas::None;          // None: the atlas set at creation stays.
	Clip clip;                          // Empty: the sprite set at creation stays.
	std::optional<PatrolClips> patrol;
	int lifetime = 0;                   // Ticks until it disappears by itself; 0 = never.
	Atlas intro_atlas = Atlas::None;    // Another atlas for the first ticks.
	int intro_until = 0;
};

struct ActionClip {
	std::vector<int> frames;
	int hold_after = 0;                 // From this time on the frame of this time stays; 0 = loop.

	int frame(int time) const
	{
		if (hold_after == 0 || time <= hold_after) return frames[static_cast<std::size_t>(time) % frames.size()];
		return frames[static_cast<std::size_t>(hold_after)];
	}
};

struct TileClip {
	Clip clip;
	bool spread = false;                // Neighbours run shifted against each other.

	int frame(int time, Point cell) const
	{
		const int shift = spread ? cell.x * 13 + cell.y * 7 : 0;
		return clip.frames[static_cast<std::size_t>(shift + time / clip.ticks) % clip.frames.size()];
	}
};

struct Sprite {
	Rect source;
	Point offset;
};

// How characters are put together from the glyphs of the text pictures.
struct Font {
	struct Part { int glyph = kNoSprite; Point offset; };
	struct Character { Part body, accent; };
	std::array<Character, 256> characters{};
	std::array<int, 128> widths{}, little_widths{};     // By the glyph of the body.
	int line_height = 0, little_line_height = 0;
};

struct TutorialHint {
	int first_column, last_column, first_row, last_row;
	std::optional<int> treasures;       // Only with this many treasures.
	int text;
};

struct TileClips {
	TileClip lava, slime_trap, slime_trap_excited, slime_drip, crusher, saw, vanishing_block, water_surface, water, lightning;
	TileClip wind_left, wind_right, wind_up, wind_down, fan_left, fan_right, fan_up, fan_down, spring, sea_background;
};

// What the two games do differently. The second game is the first with more
// in it; where they differ in what both have, it is said here.
// The first game was also sold and given away with parts of it locked.
enum class Release {
	Full,
	June1998,           // Speedy Blupi Demo, made half a year before the game was finished.
	Demo,               // Speedy Eggbert Demo
	Valueware,          // Speedy Eggbert SE Valueware
};

struct Rules {
	Release release = Release::Full;
	bool second_game = true;
	const char* folder = "sb2";         // Of data/, with the screens, the texts and the tools of the editor.
	int network_missions = 200;         // Missions for several players come after this number,
	int network_mission_count = 12;     // and there are so many.
	int regions = 32;                   // Backgrounds to choose from.
	int first_demo = 300;               // The demos are recorded missions from this number on.
	int last_official_mission = 320;    // What the cheat for editing the game's own missions reaches.
	int doors = 200;                    // How many doors a player can open in the story.
	int last_mission = 199;             // Behind the hall,
	std::vector<int> final_missions{ 199 };     // and after these the game is won.
	int golden_doors = 180;             // Those that golden keys open start here,
	int golden_door_count = 20;         // and so many are looked for in the hall.
	bool retires_old_tiles = true;      // Tiles 48 to 67 in mission files become the unknown block.
	bool starts_always_apart = false;   // In the editor every player has a start of his own, without a cheat.
	bool marks_paths = true;            // Where lifts and glue balls went is remembered.
	bool death_scenes = true;           // Blupi dies in several ways (angel, ghost, ...), by chance.
	bool surface_sounds = true;         // Steps sound of what Blupi lands on.
	bool treasure_trails = true;        // What is taken leaves sparks.
	bool light_things_drift_far = true; // Smoke and sparks fly a fixed way, through walls.
	bool glue_splashes = true;          // A glue ball bursts into drops; in the first game it blew up.
	bool careful_safe_places = true;    // A place is only safe to come back to if nothing there kills; a helicopter on the ground counts.
	bool pause_stops_shaking = true;    // In the first game the picture shook on during a pause.
	bool leaves_walls = true;           // Blupi is pushed out of walls that closed around him.
	int glued_ticks = 100;              // How long Blupi stays glued before he is taken away.
	int soft_bump_limit = -14;          // Rising faster than this, a bumped head hurts.
	int bubble_cycle = 70, second_bubbles = 28;         // Ticks between bubbles under water; twice in a cycle.
	bool all_blasts_shake = true;       // The picture shakes also when glue or a bomb of a player hits somebody.
	bool shaking_stays_on_map = true;   // At its borders the picture shakes only inwards.
	bool counts_treasures_in_worlds = false;    // Also in the hall of a world, where there are none.
	bool names_missions = true;         // Mission files have a title.
	bool marks_files = false;           // Locked editions mark what they write, and take only marked missions,
	int first_unmarked_mission = 200;   // up to this number.

	// Where the counters stand on the screen.
	Point lives_place{ -15, 417 };
	Point glue_place{ 398, 442 };
	int glue_step = 4;
	Point bomb_text_place{ 497, 452 };
	Point air_gauge_place{ 169, 450 }, power_gauge_place{ 295, 450 };
	// Where what Blupi takes flies to.
	Point ammo_counter{ 428, 430 }, bomb_counter{ 465, 438 };
};

class GameData {
public:
	static const GameData& sb2();
	static const GameData& sb1(Release release = Release::Full);        // Speedy Blupi, the first game.
	Rules rules;

	// Solidity: every tile is 4 x 4 quarters of 16 pixels; bit = row * 4 + column.
	bool solid(int tile, int column, int row) const { return (solid_[static_cast<std::size_t>(tile)] >> (row * 4 + column) & 1) != 0; }
	bool passable(int tile) const { return tile < 0 || tile >= tile_count() || solid_[static_cast<std::size_t>(tile)] == 0; }
	bool full_block(int tile) const { return tile >= 0 && tile < tile_count() && solid_[static_cast<std::size_t>(tile)] == 0xffff; }
	int tile_count() const { return static_cast<int>(solid_.size()); }

	static constexpr int kKinds = 256;
	const EntityLook& look(int kind) const { return looks_[static_cast<std::size_t>(kind)]; }
	const ActionClip* action(int id) const;
	const Sprite* sprite(Atlas atlas, int index) const;

	TileClips tiles;
	std::vector<int> lightning_strikes;                 // Ticks of a 100-tick cycle.
	std::vector<int> mirror;                            // Sprite of Blupi facing left, by sprite facing right.
	std::vector<int> walk_speed, swim_speed, surface_speed;
	Clip shield_front, shield_loop, magic_loop;
	std::map<int, std::vector<Point>> shakes;
	std::vector<TutorialHint> tutorial;
	Font font;

private:
	explicit GameData(const std::vector<std::string>& directories);

	std::vector<std::uint16_t> solid_;
	std::array<EntityLook, kKinds> looks_;
	std::map<int, ActionClip> actions_;
	std::map<Atlas, std::vector<Sprite>> sprites_;
};

} // namespace blupi
