#pragma once
#include "sim/world.h"
#include "snapshot.h"

blupi::Keys keys_from_historical(int bits);
Snapshot snapshot_of(blupi::World& w);          // Takes the sounds away.
