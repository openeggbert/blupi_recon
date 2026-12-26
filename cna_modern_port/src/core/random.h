// The pseudo-random generator of the C library the original was linked with.
// The same seed must give the same game: demos, treasure phases and editor
// variants all depend on the exact sequence.
#pragma once

#include <cstdint>

namespace blupi {

class Random {
public:
	explicit constexpr Random(std::uint32_t seed = 1) : state_(seed) {}

	constexpr void seed(std::uint32_t value) { state_ = value; }
	constexpr std::uint32_t state() const { return state_; }

	// 0..32767
	constexpr int next()
	{
		state_ = state_ * 214013u + 2531011u;
		return static_cast<int>(state_ >> 16 & 0x7fff);
	}
	// lowest..highest, both included
	constexpr int between(int lowest, int highest) { return lowest + next() % (highest - lowest + 1); }
	constexpr int below(int count) { return next() % count; }
	constexpr bool coin() { return next() % 2 == 0; }

private:
	std::uint32_t state_;
};

} // namespace blupi
