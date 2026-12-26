#include "render/draw_list.h"

namespace blupi {
namespace {

constexpr int kGlyphsPerStyle = 128;

const Font::Character& character(const Font& f, char c) { return f.characters[static_cast<unsigned char>(c)]; }

int advance(const Font& f, char c, TextStyle style)
{
	const auto& widths = style == TextStyle::Little ? f.little_widths : f.widths;
	return widths[static_cast<std::size_t>(character(f, c).body.glyph)];
}

} // namespace

int line_height(const Font& f, TextStyle style) { return style == TextStyle::Little ? f.little_line_height : f.line_height; }

int text_width(const Font& f, std::string_view text, TextStyle style)
{
	int width = 0;
	for (char c : text) width += advance(f, c, style);
	return width;
}

void draw_text(DrawList& out, const Font& f, Spot p, std::string_view text, TextStyle style)
{
	const auto part = [&](const Font::Part& g) {
		if (g.glyph == kNoSprite) return;
		if (style == TextStyle::Little) out.push_back(SpriteDraw{ Atlas::LittleText, g.glyph, p + g.offset });
		else out.push_back(SpriteDraw{ Atlas::Text, g.glyph + static_cast<int>(style) * kGlyphsPerStyle, p + g.offset });
	};
	for (char c : text) {
		part(character(f, c).body);
		part(character(f, c).accent);
		p.x += static_cast<float>(advance(f, c, style));
	}
}

void draw_centred(DrawList& out, const Font& f, Spot p, std::string_view text, TextStyle style)
{
	while (!text.empty()) {
		const auto end = text.find('\n');
		std::string_view line = text.substr(0, end);
		text = end == std::string_view::npos ? std::string_view{} : text.substr(end + 1);
		if (line.ends_with('\r')) line.remove_suffix(1);
		// The original always measured with the white letters.
		draw_text(out, f, p - Spot(Point{ text_width(f, line) / 2, 0 }), line, style);
		p.y += static_cast<float>(line.empty() ? line_height(f, style) / 2 : line_height(f, style));
	}
}

void shift(DrawList& list, std::size_t from, Point by)
{
	if (by == Point{}) return;
	for (std::size_t i = from; i < list.size(); ++i) {
		std::visit([&](auto& c) {
			if constexpr (requires { c.position; }) c.position = c.position + Spot(by);
			else c.place = c.place.moved(by.x, by.y);
		}, list[i]);
	}
}

} // namespace blupi
