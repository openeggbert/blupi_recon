// The pictures of the original: Windows bitmaps with 256 colours or true colour.
#pragma once

#include "core/binary.h"

#include <optional>

namespace blupi {

struct Bitmap {
	int width = 0, height = 0;
	Bytes rgba;                             // Four bytes a pixel, rows from the top.

	std::uint8_t* pixel(int x, int y) { return rgba.data() + (static_cast<std::size_t>(y) * static_cast<std::size_t>(width) + static_cast<std::size_t>(x)) * 4; }
	const std::uint8_t* pixel(int x, int y) const { return rgba.data() + (static_cast<std::size_t>(y) * static_cast<std::size_t>(width) + static_cast<std::size_t>(x)) * 4; }
	static Bitmap filled(int width, int height, std::uint8_t r, std::uint8_t g, std::uint8_t b, std::uint8_t a);
};

std::optional<Bitmap> load_bitmap(std::span<const std::uint8_t> file);

// Pure blue is see-through. The original compared in 65 000 colours, so the
// blues next to it count as well.
constexpr bool is_key_blue(const std::uint8_t* p) { return p[0] >> 3 == 0 && p[1] >> 2 == 0 && p[2] >> 3 == 31; }
constexpr bool is_key_red(const std::uint8_t* p) { return p[0] >> 3 == 31 && p[1] >> 2 == 0 && p[2] >> 3 == 0; }
void make_blue_transparent(Bitmap& b);

} // namespace blupi
