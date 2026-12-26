// The room Blupi takes up, which depends on what he rides.
#pragma once

#include "core/geometry.h"
#include "player/player.h"

namespace blupi {

struct World;

Rect body(const World& w, Point p);

// A strip under (or in) Blupi: as wide as he is, from and to counted from the
// bottom of his 60 pixels.
Rect feet(const World& w, Point p, int from, int to);

// The box used for touching things.
Rect touch_box(const World& w, Point p);

bool stands_on_ground(World& w);
// Is there a wall right beside his feet?
bool wall_beside(World& w, Point p, Facing side);
// Pushes Blupi out of walls that appeared around him.
void leave_walls(World& w);

} // namespace blupi
