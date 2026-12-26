#pragma once
#include "oracle.h"
#include <deque>
#include <map>

// What the historical code did to its surroundings.
struct Recorder {
	std::vector<SoundCall> sounds;
	std::vector<DrawCall> drawn;
	std::string folder;
	std::map<std::string, std::vector<std::uint8_t>> files;     // Lower-case names without folder.

	// --- Several players: what this game sent and what waits for it.
	struct Packet { int from; std::vector<std::uint8_t> bytes; bool guaranteed; };
	std::vector<Packet> sent;
	std::deque<Packet> inbox;
	unsigned kept_seed = 1;                                     // Of the random numbers, while another game has its turn.

	// --- Only for the menus.
	std::map<int, std::string> texts;                           // Without them every text is its number.
	std::vector<DrawCall> map_drawn;                            // The last small picture of a mission.
	std::string background, region;                             // The pictures loaded last.
	int music = 0, music_starts = 0;
	bool music_playing = false;
	int sound_volume = 20, music_volume = 10;
	bool true_backgrounds = true, true_scenery = true;
	std::vector<std::string> pads;
	bool german = false;
	int pad_x = 32767, pad_y = 32767, pad_buttons = 0;
	std::vector<std::string> movies;                            // Those that exist.
	std::string movie;                                          // Being played.
	struct Posted { unsigned message; std::uintptr_t w; std::intptr_t l; };
	std::deque<Posted> posted;                                  // The message queue of Windows.
	bool closed = false;
	int mouse_x = 0, mouse_y = 0;
};
extern Recorder g_recorder;
extern "C" unsigned int oracle_rand_state();
