#include "player/player.h"

#include <algorithm>

namespace blupi {

void Player::remember_safe_place(Point p)
{
	const auto length = static_cast<std::size_t>(safe_trail_length);
	if (length > 0 && safe_trail[length - 1] == p) return;
	if (length == safe_trail.size()) {
		std::shift_left(safe_trail.begin(), safe_trail.end(), 1);
		safe_trail.back() = p;
		return;
	}
	safe_trail[length] = p;
	++safe_trail_length;
}

} // namespace blupi
