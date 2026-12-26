// What to draw, in order, for whoever can draw: sprites, parts of pictures
// and text, all in the 640 x 480 units of the original screen.
#pragma once

#include "core/geometry.h"
#include "data/game_data.h"

#include <cstdint>
#include <string_view>
#include <variant>
#include <vector>

namespace blupi {

// A place on the screen. Between two ticks things may stand between pixels.
struct Spot {
	float x = 0, y = 0;

	constexpr Spot() = default;
	constexpr Spot(float px, float py) : x(px), y(py) {}
	constexpr Spot(Point p) : x(static_cast<float>(p.x)), y(static_cast<float>(p.y)) {}      // NOLINT: meant to be implicit
	friend constexpr bool operator==(const Spot&, const Spot&) = default;
	friend constexpr Spot operator+(Spot a, Spot b) { return { a.x + b.x, a.y + b.y }; }
	friend constexpr Spot operator-(Spot a, Spot b) { return { a.x - b.x, a.y - b.y }; }
};

struct SpriteDraw { Atlas atlas; int sprite; Spot position; };
// A part of the background picture or of the gauges.
struct PictureDraw { Atlas atlas; Rect source; Spot position; };
// Blupi seen through his invisibility.
struct GhostlyDraw { Atlas atlas; int sprite; Spot position; };

// The small picture of a mission; whoever made it keeps it.
struct MapDraw { Spot position; };

// A black bar, where there is nothing to show.
struct BarDraw { Rect place; };

using DrawCommand = std::variant<SpriteDraw, PictureDraw, GhostlyDraw, MapDraw, BarDraw>;

// Moves everything from the command `from` on.
void shift(std::vector<DrawCommand>& list, std::size_t from, Point by);
using DrawList = std::vector<DrawCommand>;

// --- Text. One byte is one character of Windows-1252.
enum class TextStyle { White, Gold, Slim, Little };

int text_width(const Font& font, std::string_view text, TextStyle style = TextStyle::White);
int line_height(const Font& font, TextStyle style);
void draw_text(DrawList& out, const Font& font, Spot position, std::string_view text, TextStyle style = TextStyle::White);
// Each line centred; an empty line is half as high.
void draw_centred(DrawList& out, const Font& font, Spot position, std::string_view text, TextStyle style = TextStyle::White);

} // namespace blupi
