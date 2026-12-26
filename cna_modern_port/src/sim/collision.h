// What is solid, and how far something can move.
#pragma once

#include "core/geometry.h"

namespace blupi {

struct World;

// Does the rectangle touch a wall, the edge of the world or (if asked) a crate?
// Leaves the tile it ran into in world.blocking_tile.
bool blocked(World& w, const Rect& body, bool crates_count = true);

// Moves `body` in a straight line from `start` towards `end`, pixel by pixel.
// When something is in the way, `end` becomes the last free place: false.
bool sweep(World& w, const Rect& body, Point start, Point& end);

} // namespace blupi
