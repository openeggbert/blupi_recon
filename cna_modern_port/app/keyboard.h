// The keyboard, the mouse and the game pads of CNA, as the game wants them.
#pragma once

#include "game/game.h"

#include "Microsoft/Xna/Framework/Rectangle.hpp"

#include <array>
#include <chrono>
#include <cstdlib>
#include <utility>

namespace blupi::app {

class Controls {
public:
	explicit Controls(Game& game);
	~Controls();

	// `view`: where the picture of the game lies in the window, in the units of the mouse.
	void read(const Microsoft::Xna::Framework::Rectangle& view, int picture_width);
	// Keys that are not the game's: F11, F10, F9 and F8.
	bool wants_full_screen() { return std::exchange(wishes_[0], false); }
	bool wants_other_width() { return std::exchange(wishes_[1], false); }
	bool wants_other_motion() { return std::exchange(wishes_[2], false); }
	bool wants_room_copied() { return std::exchange(wishes_[3], false); }

private:
	void read_keys();
	void read_mouse(const Microsoft::Xna::Framework::Rectangle& view, int picture_width);
	void read_pads();

	Game& game_;
	std::array<bool, 64> held_{};                   // By KeyCode.
	// Held keys come again while something is written, as letters do.
	KeyCode repeated_ = KeyCode::Other;
	std::chrono::steady_clock::time_point next_repeat_;
	MouseState mouse_;
	bool first_mouse_ = true;
	std::array<bool, 3> wishes_{}, wish_keys_{};
	const bool trace_ = std::getenv("BLUPI_TRACE") != nullptr;
	std::uint64_t typed_ = 0;                       // The subscription to typed letters.
};

} // namespace blupi::app
