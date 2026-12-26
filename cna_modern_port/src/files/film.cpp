#include "files/film.h"

#include <algorithm>

namespace blupi {
namespace {

constexpr std::uint32_t four(const char* s)
{
	std::uint32_t v = 0;
	for (int i = 3; i >= 0; --i) v = v << 8 | static_cast<std::uint8_t>(s[i]);
	return v;
}

struct Chunk {
	std::uint32_t name = 0;
	std::size_t at = 0, size = 0;           // Of what is inside.
};

// The parts of a RIFF file one after another. A file cut short ends early.
template <class F> void for_chunks(std::span<const std::uint8_t> file, std::size_t at, std::size_t end, F&& f)
{
	while (at + 8 <= end) {
		BinaryReader in(file.subspan(at, 8));
		Chunk c;
		c.name = static_cast<std::uint32_t>(in.i32());
		c.at = at + 8;
		c.size = std::min<std::size_t>(static_cast<std::uint32_t>(in.i32()), end - c.at);
		f(c);
		at = c.at + c.size + c.size % 2;
	}
}

// What a list has inside after its own name.
std::uint32_t list_name(std::span<const std::uint8_t> file, const Chunk& c) { return c.size < 4 ? 0 : static_cast<std::uint32_t>(BinaryReader(file.subspan(c.at, 4)).i32()); }

struct Stream {
	std::uint32_t kind = 0, codec = 0, scale = 1, rate = 1;
	Chunk format;
};

Stream read_stream(std::span<const std::uint8_t> file, std::size_t at, std::size_t end)
{
	Stream s;
	for_chunks(file, at, end, [&](const Chunk& c) {
		if (c.name == four("strh")) {
			BinaryReader in(file.subspan(c.at, c.size));
			s.kind = static_cast<std::uint32_t>(in.i32());
			s.codec = static_cast<std::uint32_t>(in.i32());
			in.skip(12);
			s.scale = static_cast<std::uint32_t>(in.i32());
			s.rate = static_cast<std::uint32_t>(in.i32());
		}
		if (c.name == four("strf")) s.format = c;
	});
	return s;
}

FilmFormat read_format(std::span<const std::uint8_t> bytes, std::uint32_t& codec)
{
	constexpr int kLargest = 4096;
	BinaryReader in(bytes);
	FilmFormat f;
	const auto header = static_cast<std::size_t>(in.i32());
	f.width = in.i32();
	f.height = in.i32();
	in.skip(2);
	f.bits = in.i16();
	codec = static_cast<std::uint32_t>(in.i32());
	in.skip(12);
	const int used = in.i32();
	if (f.height < 0) f.height = -f.height, f.from_the_top = true;
	if (f.width <= 0 || f.width > kLargest || f.height == 0 || f.height > kLargest) throw std::runtime_error("no picture of this size");
	if (f.bits <= 8) {
		const std::size_t colours = used > 0 && used <= 256 ? static_cast<std::size_t>(used) : 256;
		f.palette.assign(256 * 3, 0);
		for (std::size_t i = 0; i < colours && header + 4 * i + 4 <= bytes.size(); ++i)
			for (std::size_t c = 0; c < 3; ++c) f.palette[3 * i + c] = bytes[header + 4 * i + 2 - c];
	}
	return f;
}

} // namespace

std::optional<Film> Film::open(Bytes file)
{
	Film film;
	film.file_ = std::move(file);
	try {
		film.read(film.file_);
	} catch (const std::runtime_error&) {
		return std::nullopt;
	}
	if (!film.decoder_ || film.pictures_ == 0) return std::nullopt;
	return film;
}

void Film::read(std::span<const std::uint8_t> file)
{
	if (file.size() < 12 || BinaryReader(file).i32() != static_cast<std::int32_t>(four("RIFF")) || BinaryReader(file.subspan(8)).i32() != static_cast<std::int32_t>(four("AVI "))) throw std::runtime_error("no AVI file");
	int streams = 0, picture_stream = -1, sound_stream = -1;
	Bytes samples;
	Wave wave;
	int bits = 0;

	// "01wb": two digits of the stream, two letters of what it is.
	const auto take = [&](const Chunk& c) {
		const int tens = static_cast<int>(c.name & 0xff) - '0', ones = static_cast<int>(c.name >> 8 & 0xff) - '0';
		const std::uint32_t what = c.name >> 16;
		if (tens < 0 || tens > 9 || ones < 0 || ones > 9) return;
		const int stream = tens * 10 + ones;
		if (stream == picture_stream && (what == ('d' | 'c' << 8) || what == ('d' | 'b' << 8))) {
			pieces_.push_back({ c.at, c.size, false });
			++pictures_;
		}
		if (stream == picture_stream && what == ('p' | 'c' << 8)) pieces_.push_back({ c.at, c.size, true });
		if (stream == sound_stream) samples.insert(samples.end(), file.begin() + static_cast<std::ptrdiff_t>(c.at), file.begin() + static_cast<std::ptrdiff_t>(c.at + c.size));
	};

	for_chunks(file, 12, file.size(), [&](const Chunk& outer) {
		if (outer.name != four("LIST")) return;
		const std::uint32_t name = list_name(file, outer);
		if (name == four("hdrl")) {
			for_chunks(file, outer.at + 4, outer.at + outer.size, [&](const Chunk& c) {
				if (c.name != four("LIST") || list_name(file, c) != four("strl")) return;
				const Stream s = read_stream(file, c.at + 4, c.at + c.size);
				const int number = streams++;
				const auto format = file.subspan(s.format.at, s.format.size);
				if (s.kind == four("vids") && picture_stream < 0) {
					std::uint32_t codec = 0;
					const FilmFormat f = read_format(format, codec);
					decoder_ = make_film_decoder(codec, f);
					if (!decoder_) decoder_ = make_film_decoder(s.codec, f);
					picture_ = Bitmap::filled(f.width, f.height, 0, 0, 0, 255);
					if (s.scale != 0 && s.rate != 0) rate_ = s.rate, scale_ = s.scale;
					picture_stream = number;
				}
				if (s.kind == four("auds") && sound_stream < 0) {
					BinaryReader in(format);
					const bool plain = in.i16() == 1;
					wave.channels = in.i16();
					wave.rate = in.i32();
					in.skip(6);
					bits = in.i16();
					if (plain && (bits == 8 || bits == 16) && (wave.channels == 1 || wave.channels == 2) && wave.rate > 0) sound_stream = number;
				}
			});
		}
		if (name == four("movi")) {
			for_chunks(file, outer.at + 4, outer.at + outer.size, [&](const Chunk& c) {
				if (c.name == four("LIST")) for_chunks(file, c.at + 4, c.at + c.size, take);       // A group read at once.
				else take(c);
			});
		}
	});
	if (sound_stream >= 0 && !samples.empty()) {
		wave.samples = bits == 16 ? std::move(samples) : widened(samples);
		sound_ = std::move(wave);
	}
}

const Bitmap& Film::show(int number)
{
	while (shown_ < number && next_ < pieces_.size()) {
		const Piece& p = pieces_[next_++];
		const auto bytes = std::span<const std::uint8_t>(file_).subspan(p.at, p.size);
		if (p.palette) {
			if (bytes.size() >= 4) decoder_->change_palette(bytes[0], bytes.subspan(4));
			continue;
		}
		try {
			if (!bytes.empty()) decoder_->decode(bytes, picture_);
		} catch (const std::runtime_error&) {       // A piece cut short: what there is of it is shown.
		}
		++shown_;
	}
	return picture_;
}

} // namespace blupi
