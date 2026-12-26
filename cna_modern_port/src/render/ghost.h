// Blupi while he is invisible: only his outline, filled with a pattern.
#pragma once

#include "data/game_data.h"
#include "files/bitmap.h"

namespace blupi {

inline constexpr int kGhostSize = 64;

// `objects` and `blupi` are the pictures as they were read, nothing made
// see-through yet. The result is ready to be drawn.
Bitmap compose_ghost(const GameData& data, const Bitmap& objects, const Bitmap& blupi, Atlas blupi_atlas, int sprite);

} // namespace blupi
