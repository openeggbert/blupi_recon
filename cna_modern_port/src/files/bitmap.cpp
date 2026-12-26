#include "files/bitmap.h"

#include <array>
#include <cstdlib>

namespace blupi {

Bitmap Bitmap::filled(int width, int height, std::uint8_t r, std::uint8_t g, std::uint8_t b, std::uint8_t a)
{
	Bitmap out{ width, height, Bytes(static_cast<std::size_t>(width) * static_cast<std::size_t>(height) * 4) };
	for (std::size_t i = 0; i < out.rgba.size(); i += 4) {
		out.rgba[i] = r;
		out.rgba[i + 1] = g;
		out.rgba[i + 2] = b;
		out.rgba[i + 3] = a;
	}
	return out;
}

std::optional<Bitmap> load_bitmap(std::span<const std::uint8_t> file)
{
	constexpr int kLargest = 16384;
	try {
		BinaryReader in(file);
		if (in.u8() != 'B' || in.u8() != 'M') return std::nullopt;
		in.skip(8);
		const auto pixels_at = static_cast<std::size_t>(in.i32());
		const auto header_size = static_cast<std::size_t>(in.i32());
		const int width = in.i32(), signed_height = in.i32();
		in.skip(2);
		const int bits = in.i16(), compression = in.i32();
		in.skip(12);
		int colours = in.i32();
		const int height = std::abs(signed_height);
		if (header_size < 40 || compression != 0 || (bits != 8 && bits != 24) || width <= 0 || height <= 0 || width > kLargest || height > kLargest) return std::nullopt;

		std::array<std::array<std::uint8_t, 3>, 256> palette{};
		if (bits == 8) {
			if (colours <= 0 || colours > 256) colours = 256;
			BinaryReader table(file.subspan(14 + header_size));
			for (int i = 0; i < colours; ++i) {
				const std::uint8_t b = table.u8(), g = table.u8(), r = table.u8();
				table.skip(1);
				palette[static_cast<std::size_t>(i)] = { r, g, b };
			}
		}

		const std::size_t row_size = (static_cast<std::size_t>(width) * static_cast<std::size_t>(bits / 8) + 3) / 4 * 4;      // Rows end on four bytes.
		if (file.size() < pixels_at || file.size() - pixels_at < row_size * static_cast<std::size_t>(height)) return std::nullopt;
		Bitmap out{ width, height, Bytes(static_cast<std::size_t>(width) * static_cast<std::size_t>(height) * 4) };
		for (int y = 0; y < height; ++y) {
			const int row = signed_height > 0 ? height - 1 - y : y;         // Usually the last row comes first.
			const std::uint8_t* from = file.data() + pixels_at + row_size * static_cast<std::size_t>(row);
			std::uint8_t* to = out.pixel(0, y);
			for (int x = 0; x < width; ++x, to += 4) {
				if (bits == 8) {
					const auto& c = palette[*from++];
					to[0] = c[0];
					to[1] = c[1];
					to[2] = c[2];
				} else {
					to[2] = *from++;
					to[1] = *from++;
					to[0] = *from++;
				}
				to[3] = 255;
			}
		}
		return out;
	} catch (const std::runtime_error&) {
		return std::nullopt;
	}
}

void make_blue_transparent(Bitmap& b)
{
	for (std::size_t i = 0; i < b.rgba.size(); i += 4)
		if (is_key_blue(&b.rgba[i])) b.rgba[i] = b.rgba[i + 1] = b.rgba[i + 2] = b.rgba[i + 3] = 0;
}

} // namespace blupi
