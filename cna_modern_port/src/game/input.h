// What the player does with the keyboard, the mouse and the game pad.
#pragma once

#include "core/geometry.h"

#include <optional>

namespace blupi {

enum class KeyCode {
	Other, Backspace, Enter, Pause, Escape, Space, End, Home, Left, Up, Right, Down, Delete, Shift, Control,
	F1, F2, F3, F4, F5, F6, F7, F8,
	A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z,
};

inline std::optional<char> letter_of(KeyCode k)
{
	if (k < KeyCode::A || k > KeyCode::Z) return std::nullopt;
	return static_cast<char>('A' + (static_cast<int>(k) - static_cast<int>(KeyCode::A)));
}

enum class MouseButton { Left, Right };

struct MouseState {
	Point position;                     // On the 640 x 480 screen.
	bool left = false, right = false;
	bool control = false;               // The Ctrl key is held.
};

struct GamePad {
	bool left = false, right = false, up = false, down = false;
	bool jump = false, high_jump = false, low = false, fire = false;    // Its four buttons.
};

} // namespace blupi
