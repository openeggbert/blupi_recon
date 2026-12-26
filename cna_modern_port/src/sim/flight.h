#pragma once

#include "sim/world.h"

namespace blupi {

// Sends an icon on its way. One already flying lands at once.
void launch(World& w, Cargo cargo, Point start, Point end);
void step_flight(World& w);
// The pictures are all different, so a saved game keeps only them.
Cargo cargo_with_sprite(int sprite);
// A ghost leaves sparks behind.
void trail_sparks(World& w);

inline Point life_icon_place(int lives) { return { lives * 20 - 5, 417 }; }
inline constexpr Point kTreasureCounter{ 572, 436 }, kDynamitePlace{ 505, 414 };
constexpr Point door_key_place(DoorKey k) { return { 520 + 10 * static_cast<int>(k), 418 }; }

} // namespace blupi
