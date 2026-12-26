// The sounds of the original: wave files with plain samples.
#pragma once

#include "core/binary.h"

#include <optional>

namespace blupi {

struct Wave {
	int rate = 0;                           // Samples a second.
	int channels = 0;
	Bytes samples;                          // 16 bits each, the low byte first.
};

std::optional<Wave> load_wave(std::span<const std::uint8_t> file);
Bytes widened(std::span<const std::uint8_t> eight_bits);         // Samples from 0 to 255 around 128, as 16 bits.

// A stereo stream of numbers from -1 to 1 as a wave file.
Bytes save_wave(std::span<const float> stereo, int rate);

} // namespace blupi
