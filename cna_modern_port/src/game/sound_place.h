// How loud a sound is and from where it comes, by its place in the view.
// The numbers are hundredths of a decibel, as the original gave them to the
// sound card.
#pragma once

#include "core/geometry.h"
#include "core/units.h"

#include <cmath>
#include <optional>

namespace blupi {

struct SoundPlace {
	int volume = 0;                         // 0 = as recorded; negative = quieter.
	int pan = 0;                            // Negative = from the left.

	// What a loudspeaker gets of it, from 0 to 1.
	float left() const { return gain(volume - (pan > 0 ? pan : 0)); }
	float right() const { return gain(volume + (pan < 0 ? pan : 0)); }
	static float gain(int hundredths) { return std::pow(10.0F, static_cast<float>(hundredths) / 2000.0F); }
};

inline constexpr int kLoudest = 20;         // Of the volume setting.

// Nothing: it is too far away to be heard, or the sound is turned off.
constexpr std::optional<SoundPlace> place_sound(Point in_view, int volume_setting)
{
	constexpr int kSilence = -2500, kFarthest = -10000;
	if (volume_setting <= 0) return std::nullopt;
	const auto beyond = [](int at, int size) {
		const int quieter = at < 0 ? at * 2500 / size : at > size ? (size - at) * 2500 / size : 0;
		return quieter < kFarthest ? kFarthest : quieter;
	};
	const int x = beyond(in_view.x, kViewWidth), y = beyond(in_view.y, kViewHeight);
	const int volume = (x < y ? x : y) - (kLoudest - volume_setting) * (-kSilence / kLoudest);
	if (volume <= kSilence) return std::nullopt;
	return SoundPlace{ volume, static_cast<int>(static_cast<long>(in_view.x) * 5000 / kViewWidth) - 2500 };
}

// How loud the music is at each step of its setting, from 0 to 1. The steps
// are those the original gave to the sound card.
constexpr float music_level(int volume_setting)
{
	constexpr int kSteps[] = { 0x0000, 0x1111, 0x2222, 0x3333, 0x4444, 0x5555, 0x6666, 0x7777, 0x8888, 0x9999, 0xAAAA,
		0xBBBB, 0xCCCC, 0xDDDD, 0xEEEE, 0xF222, 0xF555, 0xF777, 0xFAAA, 0xFDDD, 0xFFFF };
	const int step = volume_setting < 0 ? 0 : volume_setting > kLoudest ? kLoudest : volume_setting;
	return static_cast<float>(kSteps[step]) / 65535.0F;
}

} // namespace blupi
