#include "core/one_of.h"
#include "files/film.h"

#include <algorithm>
#include <array>
#include <cctype>

namespace blupi {
namespace {

using Pixel = std::array<std::uint8_t, 3>;      // Red, green, blue.

// Pictures of 256 colours: a palette may change under them.
class Indexed {
public:
	explicit Indexed(const FilmFormat& f) : width(f.width), height(f.height), palette(f.palette), indices(static_cast<std::size_t>(f.width) * static_cast<std::size_t>(f.height), 0) {}

	void put(int x, int y, std::uint8_t index)
	{
		if (x >= 0 && y >= 0 && x < width && y < height) indices[static_cast<std::size_t>(y) * static_cast<std::size_t>(width) + static_cast<std::size_t>(x)] = index;
	}
	void change(int first, std::span<const std::uint8_t> colours)
	{
		for (std::size_t i = 0; 4 * i + 3 < colours.size() && static_cast<std::size_t>(first) + i < 256; ++i)
			for (std::size_t c = 0; c < 3; ++c) palette[3 * (static_cast<std::size_t>(first) + i) + c] = colours[4 * i + c];
	}
	void show(Bitmap& picture) const
	{
		for (std::size_t i = 0; i < indices.size(); ++i)
			for (std::size_t c = 0; c < 3; ++c) picture.rgba[4 * i + c] = palette[3U * indices[i] + c];
	}

	int width, height;
	std::vector<std::uint8_t> palette, indices;
};

void put(Bitmap& picture, int x, int y, const Pixel& p)
{
	if (x < 0 || y < 0 || x >= picture.width || y >= picture.height) return;
	std::ranges::copy(p, picture.pixel(x, y));
}

// Five bits a colour.
Pixel colour_of_555(int v)
{
	const auto wide = [](int five) { return static_cast<std::uint8_t>(five << 3 | five >> 2); };
	return { wide(v >> 10 & 31), wide(v >> 5 & 31), wide(v & 31) };
}

// --- Pictures as they are

class PlainPictures final : public FilmDecoder {
public:
	explicit PlainPictures(const FilmFormat& f) : format_(f), indexed_(f) {}

	void decode(std::span<const std::uint8_t> piece, Bitmap& picture) override
	{
		const std::size_t bytes = static_cast<std::size_t>(format_.bits) / 8, row = (static_cast<std::size_t>(format_.width) * bytes + 3) / 4 * 4;
		for (int i = 0; i < format_.height; ++i) {
			const int y = format_.from_the_top ? i : format_.height - 1 - i;
			if (row * static_cast<std::size_t>(i + 1) > piece.size()) break;
			const std::uint8_t* p = piece.data() + row * static_cast<std::size_t>(i);
			for (int x = 0; x < format_.width; ++x, p += bytes) {
				if (bytes == 1) indexed_.put(x, y, p[0]);
				else if (bytes == 2) put(picture, x, y, colour_of_555(p[0] | p[1] << 8));
				else put(picture, x, y, { p[2], p[1], p[0] });
			}
		}
		if (bytes == 1) indexed_.show(picture);
	}
	void change_palette(int first, std::span<const std::uint8_t> colours) override { indexed_.change(first, colours); }

private:
	FilmFormat format_;
	Indexed indexed_;
};

// --- Microsoft RLE: runs of one colour, and jumps over what stays

class RunLengths final : public FilmDecoder {
public:
	explicit RunLengths(const FilmFormat& f) : indexed_(f) {}

	void decode(std::span<const std::uint8_t> piece, Bitmap& picture) override
	{
		BinaryReader in(piece);
		int x = 0, y = indexed_.height - 1;
		try {
			for (;;) {
				const int count = in.u8(), value = in.u8();
				if (count > 0) {
					for (int i = 0; i < count; ++i) indexed_.put(x++, y, static_cast<std::uint8_t>(value));
				} else if (value == 0) {        // The end of a row,
					x = 0;
					--y;
				} else if (value == 1) {        // of the picture;
					break;
				} else if (value == 2) {        // a jump;
					x += in.u8();
					y -= in.u8();
				} else {                        // pixels as they are.
					for (int i = 0; i < value; ++i) indexed_.put(x++, y, in.u8());
					if (value % 2 != 0) in.skip(1);
				}
			}
		} catch (const std::runtime_error&) {
		}
		indexed_.show(picture);
	}
	void change_palette(int first, std::span<const std::uint8_t> colours) override { indexed_.change(first, colours); }

private:
	Indexed indexed_;
};

// --- Microsoft Video 1: squares of 4 x 4 pixels from the bottom left, each
// left as it was, or in one colour, or two, or two for each of its quarters

class Video1 final : public FilmDecoder {
public:
	explicit Video1(const FilmFormat& f) : wide_(f.bits == 16), indexed_(f) {}

	void decode(std::span<const std::uint8_t> piece, Bitmap& picture) override
	{
		BinaryReader in(piece);
		try {
			squares(in, picture);
		} catch (const std::runtime_error&) {
		}
		if (!wide_) indexed_.show(picture);
	}
	void change_palette(int first, std::span<const std::uint8_t> colours) override { indexed_.change(first, colours); }

private:
	void squares(BinaryReader& in, Bitmap& picture)
	{
		const int columns = picture.width / 4, rows = picture.height / 4;
		int left_as_it_was = 0;
		for (int row = rows - 1; row >= 0; --row) {
			for (int column = 0; column < columns; ++column) {
				if (left_as_it_was > 0) {
					--left_as_it_was;
					continue;
				}
				const int low = in.u8(), high = in.u8();
				if ((high & 0xfc) == 0x84) {
					left_as_it_was = (high - 0x84) * 256 + low - 1;
					continue;
				}
				// Which pixels have the first colour of their pair: a bit for each.
				int pattern = high << 8 | low;
				std::array<int, 8> colours{};
				bool quarters = false;
				if (high < 0x80) {
					colours[0] = colour(in);
					colours[1] = colour(in);
					quarters = wide_ && (colours[0] & 0x8000) != 0;
				} else if (!wide_ && high >= 0x90) {
					colours[0] = colour(in);
					colours[1] = colour(in);
					quarters = true;
				} else {
					colours[0] = wide_ ? pattern : low;
					pattern = 0xffff;
				}
				if (quarters)
					for (std::size_t i = 2; i < colours.size(); ++i) colours[i] = colour(in);
				for (int y = 0; y < 4; ++y) {
					for (int x = 0; x < 4; ++x, pattern >>= 1) {
						const int pair = quarters ? (y / 2 * 2 + x / 2) * 2 : 0;
						const int c = colours[static_cast<std::size_t>(pair + (pattern & 1 ? 0 : 1))];
						const Point at{ column * 4 + x, row * 4 + 3 - y + bottom_rest(picture) };
						if (wide_) put(picture, at.x, at.y, colour_of_555(c));
						else indexed_.put(at.x, at.y, static_cast<std::uint8_t>(c));
					}
				}
			}
		}
	}
	int colour(BinaryReader& in) const { return wide_ ? in.i16() & 0xffff : in.u8(); }
	// A height that is not a multiple of four has its rest at the top.
	static int bottom_rest(const Bitmap& picture) { return picture.height % 4; }

	bool wide_;
	Indexed indexed_;
};

// --- Cinepak: strips of squares, made from two books of small patterns that
// change from picture to picture

class Cinepak final : public FilmDecoder {
public:
	explicit Cinepak(const FilmFormat& f) : indexed_(f.bits == 8), indices_(f) {}

	void decode(std::span<const std::uint8_t> piece, Bitmap& picture) override
	{
		if (piece.size() < 10) return;
		const bool own_books = (piece[0] & 1) != 0;     // Otherwise a strip goes on with those of the strip above.
		const std::size_t strips = std::min<std::size_t>(big(piece, 8), books_.size());
		std::size_t at = 10;
		int top = 0;
		for (std::size_t s = 0; s < strips && at + 12 <= piece.size(); ++s) {
			const std::size_t size = std::min<std::size_t>(big(piece, at + 2), piece.size() - at);
			if (size < 12) break;
			Area area{ static_cast<int>(big(piece, at + 6)), static_cast<int>(big(piece, at + 4)), static_cast<int>(big(piece, at + 10)), static_cast<int>(big(piece, at + 8)) };
			if (area.top == 0) area.top = top, area.bottom += top;
			top = area.bottom;
			if (s > 0 && !own_books) books_[s] = books_[s - 1];
			strip(piece.subspan(at + 12, size - 12), area, books_[s], picture);
			at += size;
		}
		if (indexed_) indices_.show(picture);
	}
	void change_palette(int first, std::span<const std::uint8_t> colours) override { indices_.change(first, colours); }

private:
	struct Area { int left, top, right, bottom; };
	using Pattern = std::array<Pixel, 4>;           // 2 x 2 pixels.
	struct Books { std::array<Pattern, 256> coarse{}, fine{}; };

	static std::uint32_t big(std::span<const std::uint8_t> b, std::size_t at) { return static_cast<std::uint32_t>(b[at] << 8 | b[at + 1]); }

	void strip(std::span<const std::uint8_t> bytes, const Area& area, Books& books, Bitmap& picture)
	{
		for (std::size_t at = 0; at + 4 <= bytes.size();) {
			const std::uint32_t what = big(bytes, at);
			const std::size_t size = std::min<std::size_t>(big(bytes, at + 2), bytes.size() - at);
			if (size < 4) break;
			const auto inside = bytes.subspan(at + 4, size - 4);
			at += size;
			if (what >= 0x2000 && what <= 0x2700) book(inside, (what & 0x0200) != 0 ? books.coarse : books.fine, (what & 0x0100) != 0, (what & 0x0400) != 0);
			if (what >= 0x3000 && what <= 0x3200) return squares(inside, area, books, what == 0x3100, what == 0x3200, picture);
		}
	}

	void book(std::span<const std::uint8_t> bytes, std::array<Pattern, 256>& book, bool only_some, bool one_colour)
	{
		std::size_t at = 0;
		std::uint32_t which = 0, bit = 0;
		for (Pattern& pattern : book) {
			if (only_some) {
				if ((bit >>= 1) == 0) {
					if (at + 4 > bytes.size()) return;
					which = big(bytes, at) << 16 | big(bytes, at + 2);
					at += 4;
					bit = 0x80000000U;
				}
				if ((which & bit) == 0) continue;
			}
			const std::size_t size = one_colour ? 4 : 6;
			if (at + size > bytes.size()) return;
			const int u = one_colour ? 0 : static_cast<std::int8_t>(bytes[at + 4]), v = one_colour ? 0 : static_cast<std::int8_t>(bytes[at + 5]);
			for (std::size_t i = 0; i < 4; ++i) {
				const int light = bytes[at + i];
				const auto part = [](int c) { return static_cast<std::uint8_t>(std::clamp(c, 0, 255)); };
				pattern[i] = { part(light + 2 * v), part(light - u / 2 - v), part(light + 2 * u) };
			}
			at += size;
		}
	}

	void squares(std::span<const std::uint8_t> bytes, const Area& area, const Books& books, bool some_stay, bool all_coarse, Bitmap& picture)
	{
		std::size_t at = 0;
		std::uint32_t flags = 0, bit = 0;
		bool cut_short = false;
		const auto flag = [&] {
			if ((bit >>= 1) == 0) {
				if (at + 4 > bytes.size()) return cut_short = true, false;
				flags = big(bytes, at) << 16 | big(bytes, at + 2);
				at += 4;
				bit = 0x80000000U;
			}
			return (flags & bit) != 0;
		};
		for (int y = area.top; y < area.bottom; y += 4) {
			for (int x = area.left; x < area.right; x += 4) {
				if (some_stay && !flag()) {
					if (cut_short) return;
					continue;
				}
				const bool fine = !all_coarse && flag();
				if (cut_short || at + (fine ? 4 : 1) > bytes.size()) return;
				if (fine) {
					for (int i = 0; i < 4; ++i) {
						const Pattern& p = books.fine[bytes[at++]];
						for (int k = 0; k < 4; ++k) put_pixel(picture, x + i % 2 * 2 + k % 2, y + i / 2 * 2 + k / 2, p[static_cast<std::size_t>(k)]);
					}
				} else {
					const Pattern& p = books.coarse[bytes[at++]];
					for (int k = 0; k < 16; ++k) put_pixel(picture, x + k % 4, y + k / 4, p[static_cast<std::size_t>(k / 8 * 2 + k % 4 / 2)]);
				}
			}
		}
	}

	void put_pixel(Bitmap& picture, int x, int y, const Pixel& p)
	{
		if (indexed_) indices_.put(x, y, p[0]);
		else put(picture, x, y, p);
	}

	bool indexed_;
	Indexed indices_;
	std::array<Books, 32> books_{};
};

} // namespace

std::unique_ptr<FilmDecoder> make_film_decoder(std::uint32_t codec, const FilmFormat& format)
{
	std::string name;
	for (int i = 0; i < 4; ++i) name += static_cast<char>(std::tolower(static_cast<int>(codec >> (8 * i) & 0xff)));
	const bool plain = codec == 0 || name == "dib ", runs = codec == 1 || name == "mrle" || name == "rle ";
	if (plain && one_of(format.bits, 8, 16, 24, 32)) return std::make_unique<PlainPictures>(format);
	if (runs && format.bits == 8) return std::make_unique<RunLengths>(format);
	if (one_of(name, std::string("cram"), std::string("msvc"), std::string("wham")) && one_of(format.bits, 8, 16)) return std::make_unique<Video1>(format);
	if (name == "cvid" && one_of(format.bits, 8, 24, 32)) return std::make_unique<Cinepak>(format);
	return nullptr;
}

} // namespace blupi
