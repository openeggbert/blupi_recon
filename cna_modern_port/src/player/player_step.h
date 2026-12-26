// One tick of Blupi's life.
#pragma once

#include "player/player.h"

#include <optional>

namespace blupi {

struct World;

void step_player(World& w);

// Blupi loses a life. With two ways to die, chance decides.
void kill_player(World& w, Action how, std::optional<Action> or_so = {});

} // namespace blupi
