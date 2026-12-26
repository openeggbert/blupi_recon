// Random missions that put everything the game knows close to Blupi.
#pragma once
#include "core/binary.h"
#include "sim/world.h"

// With the data of the first game only what that game has is put in.
blupi::Bytes random_arena(unsigned seed, const blupi::GameData& data = blupi::GameData::sb2());
