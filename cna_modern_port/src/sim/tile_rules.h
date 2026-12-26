// What the tiles around a place mean. A place is always the top left corner of
// a 60 x 60 body.
#pragma once

#include "core/geometry.h"
#include "core/sound.h"

#include <optional>

namespace blupi {

struct World;

bool vanished(const World& w);                          // Are the vanishing blocks away just now?
bool passable(const World& w, int t);                   // Nothing solid in it.
bool full_block(const World& w, int t);                 // Nothing but solid.

enum class Bar { None, Hang, FloorBelow };
Bar bar_at(World& w, Point p);

bool in_lava(const World& w, Point p);
bool in_slime_trap(const World& w, Point p);
bool under_slime_drip(const World& w, Point p, bool even_idle);
bool in_saw(const World& w, Point p);
bool under_crusher(const World& w, Point p);            // Only while it is down.
bool under_lightning(const World& w, Point p);          // Even while it does not strike.
bool on_spring(const World& w, Point p);
bool on_vanishing_block(const World& w, Point p);
std::optional<Point> switch_at(const World& w, Point p);
std::optional<Point> bridge_at(const World& w, Point p);
std::optional<Point> locked_door_at(const World& w, Point p);   // A coloured door just ahead of Blupi.
int teleporter_at(const World& w, Point p);             // Its tile, or tile::kNone.
std::optional<Point> teleporter_exit(const World& w, Point p);
int portal_at(const World& w, Point p);                 // Number of the world behind it, or -1.

bool at_water_surface(const World& w, Point p);
bool under_water(const World& w, Point p);
bool out_of_water(const World& w, Point p);

bool lightning_near(const World& w, Point cell);        // Close enough to strike Blupi.
bool lightning_strikes(const World& w, Point cell);
void thunder(World& w, Point cell);                     // Its sound, while it is active.

void flip_switch(World& w, Point cell, bool on);        // Stops or starts the saws beside it.
bool break_fan(World& w, Point p);                      // Touching a fan destroys it and its wind.

Sound surface_sound(const World& w, Sound s, int t);                    // Landing or a bump on a certain material.

} // namespace blupi
