// Doors, treasures and what a mission leads to.
#pragma once

#include "core/geometry.h"
#include "sim/world.h"

namespace blupi {

// Lifts the door in a cell; it leaves an entity that slides up.
void open_door(World& w, Point cell);
// Doors that ask for a number of treasures.
void open_treasure_doors(World& w);
// Opens what earlier success has opened in a world map or in the hall.
void adapt_doors(World& w, bool custom_mission, int mission);

void finish_mission(World& w);      // Sets progress.outcome after the goal was reached.
void lose_game(World& w);

} // namespace blupi
