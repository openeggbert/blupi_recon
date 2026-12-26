// The films of the original: AVI files with the codecs of their time
// (Microsoft Video 1, Cinepak, RLE, or none).
#pragma once

#include "files/bitmap.h"
#include "files/wave.h"

#include <memory>
#include <optional>
#include <vector>

namespace blupi {

struct FilmFormat {
	int width = 0, height = 0;
	bool from_the_top = false;              // Plain pictures are otherwise stored from the bottom.
	int bits = 0;                           // A pixel, before it was compressed.
	std::vector<std::uint8_t> palette;      // Three bytes a colour, with 8 bits a pixel.
};

// Turns the pieces of a film into pictures. Every piece only says what is
// different from the picture before.
class FilmDecoder {
public:
	virtual ~FilmDecoder() = default;
	virtual void decode(std::span<const std::uint8_t> piece, Bitmap& picture) = 0;
	virtual void change_palette(int first, std::span<const std::uint8_t> /*colours*/) { static_cast<void>(first); }
};

// `codec`: the four letters in the file, in any case. Nothing for others.
std::unique_ptr<FilmDecoder> make_film_decoder(std::uint32_t codec, const FilmFormat& format);

class Film {
public:
	// Nothing if it is no film, or one with another codec.
	static std::optional<Film> open(Bytes file);

	int width() const { return picture_.width; }
	int height() const { return picture_.height; }
	int frames() const { return static_cast<int>(pictures_); }
	double frames_per_second() const { return static_cast<double>(rate_) / scale_; }
	const std::optional<Wave>& sound() const { return sound_; }

	// The picture with this number, counted from 0. Only forwards.
	const Bitmap& show(int number);
	int shown() const { return shown_; }    // -1: none yet.

private:
	struct Piece { std::size_t at, size; bool palette; };
	Film() = default;
	void read(std::span<const std::uint8_t> file);

	Bytes file_;
	std::vector<Piece> pieces_;
	std::size_t next_ = 0, pictures_ = 0;
	std::uint32_t rate_ = 1, scale_ = 1;
	int shown_ = -1;
	std::unique_ptr<FilmDecoder> decoder_;
	Bitmap picture_;
	std::optional<Wave> sound_;
};

} // namespace blupi
