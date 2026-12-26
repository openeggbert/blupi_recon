// The words the player can type while playing. They change the world at once.
#pragma once

namespace blupi {

struct World;

// The numbers are those of the historical list of words.
enum class Cheat {
	KillEnemies = 2, Skateboard = 6, Helicopter = 7, Jeep = 8, AllTreasures = 9, GoToGoal = 10,
	Shield = 12, Lollipop = 13, Bombs = 14, GlueAmmo = 15, Tank = 16, Charge = 17, Invisibility = 18, Hovercraft = 22, Dynamite = 23, DoorKeys = 24,
};

void apply_cheat(World& w, Cheat c);

} // namespace blupi
