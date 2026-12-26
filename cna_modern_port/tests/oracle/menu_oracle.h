// The whole historical game, menus included, fed with messages of Windows.
#pragma once

#include "oracle.h"

#include <map>
#include <optional>

class MenuOracle {
public:
	struct Setup {
		std::string data;                               // An installed game.
		std::map<int, std::string> texts;
		std::vector<std::string> pads, movies;
		bool german = false;                            // The help of the German first game is laid out otherwise.
		std::map<std::string, std::vector<std::uint8_t>> files;     // Already written, by their names in lower case.
	};
	struct Music { int track, starts, volume; bool playing; };

	explicit MenuOracle(const Setup& setup);
	~MenuOracle();

	void key(int virtual_key, bool down);
	void type(unsigned char c);
	enum class Mouse { Down, Move, Up };
	void mouse(Mouse what, bool right, int x, int y, bool left_held, bool right_held, bool control);
	void set_pad(int x, int y, int buttons);            // 0 to 65535, the middle is 32767; a bit per button.
	void tick();                                        // UpdateFrame and SetDecor.
	void movie_finished();

	int phase() const;                                  // As WM_PHASE_...
	bool shows_world() const;
	bool closed() const;
	const std::vector<DrawCall>& drawn() const;
	const std::vector<DrawCall>& map_drawn() const;     // The map that the picture 8 shows.
	std::string background() const;
	std::string movie() const;
	int cursor() const;                                 // SPRITE_...
	Music music() const;
	int sound_volume() const;
	bool true_backgrounds() const;
	bool true_scenery() const;
	const std::map<std::string, std::vector<std::uint8_t>>& files() const;
	Snapshot snapshot() const;                          // Takes the sounds away.
	void set_random(unsigned seed);
	void align_doors_word();                            // A loaded game may open all doors without the menus knowing.
	void set_trail(int x, int y);                       // Where the last trail was left.

private:
	void send(unsigned message, std::uintptr_t w, std::intptr_t l);
	struct Game;
	Oracle world_;
	std::unique_ptr<Game> game_;
};
