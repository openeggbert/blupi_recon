// Makes the tiles of neighbouring cells fit together after a change.
#pragma once

#include "core/geometry.h"

namespace blupi {

struct Borders;
struct World;

// Chooses the right tiles in this cell and its four neighbours, removes things
// caught in solid ground, and lets lightning grow down from its cloud.
void adapt_borders(World& w, const Borders& borders, Point cell);

} // namespace blupi
