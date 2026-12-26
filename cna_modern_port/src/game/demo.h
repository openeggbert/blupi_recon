// Recorded games: which keys were held from which tick on (demoNNN.blp).
#pragma once

#include "core/binary.h"
#include "sim/world.h"

#include <optional>
#include <vector>

namespace blupi {

// The bits of a set of keys in the files.
Keys keys_from_bits(int bits);
int bits_of(Keys k);

struct DemoRecording {
	struct Change { int tick; Keys keys; };

	std::vector<Change> changes;
	static constexpr std::size_t kMaxChanges = 10000;
};

std::optional<DemoRecording> load_demo(std::span<const std::uint8_t> file);
Bytes save_demo(const DemoRecording& demo);

} // namespace blupi
