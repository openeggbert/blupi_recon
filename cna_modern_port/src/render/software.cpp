#include "render/software.h"

#include <cmath>

namespace blupi {
namespace {

// Copies a part of `from` to `at`; see-through pixels are left out.
void copy(Bitmap& to, const Bitmap& from, Rect source, Point at)
{
	for (int y = 0; y < source.height(); ++y) {
		const int sy = source.top + y, ty = at.y + y;
		if (sy < 0 || sy >= from.height || ty < 0 || ty >= to.height) continue;
		for (int x = 0; x < source.width(); ++x) {
			const int sx = source.left + x, tx = at.x + x;
			if (sx < 0 || sx >= from.width || tx < 0 || tx >= to.width) continue;
			const std::uint8_t* p = from.pixel(sx, sy);
			if (p[3] != 0) std::copy(p, p + 4, to.pixel(tx, ty));
		}
	}
}

Point whole(Spot s) { return { static_cast<int>(std::floor(s.x)), static_cast<int>(std::floor(s.y)) }; }

struct Painter {
	Bitmap& target;
	const Frame& frame;
	PictureBook& book;

	void operator()(const SpriteDraw& d) const
	{
		const auto file = file_of(d.atlas);
		const auto place = sprite_place(book.data(), d.atlas, d.sprite);
		const Bitmap* picture = file ? book.picture(*file) : nullptr;
		if (picture && place) copy(target, *picture, place->source, whole(d.position) + place->offset);
	}
	void operator()(const PictureDraw& d) const
	{
		const Bitmap* picture = d.atlas == Atlas::Background ? book.background(frame.background) : file_of(d.atlas) ? book.picture(*file_of(d.atlas)) : nullptr;
		if (picture) copy(target, *picture, d.source, whole(d.position));
	}
	void operator()(const GhostlyDraw& d) const
	{
		if (const Bitmap* ghost = book.ghost(d.atlas, d.sprite)) copy(target, *ghost, { 0, 0, ghost->width, ghost->height }, whole(d.position));
	}
	void operator()(const BarDraw& d) const
	{
		for (int y = std::max(d.place.top, 0); y < std::min(d.place.bottom, target.height); ++y)
			for (int x = std::max(d.place.left, 0); x < std::min(d.place.right, target.width); ++x) {
				std::uint8_t* p = target.pixel(x, y);
				p[0] = p[1] = p[2] = 0;
				p[3] = 255;
			}
	}
	void operator()(const MapDraw& d) const
	{
		if (frame.map) copy(target, *frame.map, { 0, 0, frame.map->width, frame.map->height }, whole(d.position));
	}
};

} // namespace

void render(Bitmap& target, const Frame& frame, PictureBook& book)
{
	if (!frame.list) return;
	for (const DrawCommand& c : *frame.list) std::visit(Painter{ target, frame, book }, c);
}

void render_stretched(Bitmap& target, const Bitmap& picture, const Rect& place)
{
	for (int y = std::max(place.top, 0); y < std::min(place.bottom, target.height); ++y)
		for (int x = std::max(place.left, 0); x < std::min(place.right, target.width); ++x) {
			const std::uint8_t* p = picture.pixel((x - place.left) * picture.width / place.width(), (y - place.top) * picture.height / place.height());
			std::copy(p, p + 4, target.pixel(x, y));
		}
}

Bitmap render_map(const DrawList& scene, const std::string& background, PictureBook& book)
{
	Bitmap view = Bitmap::filled(kViewWidth, kViewHeight, 0, 0, 0, 255);
	render(view, { &scene, background, nullptr }, book);

	Bitmap map = Bitmap::filled(kMapSize2D.x, kMapSize2D.y, 0, 0, 0, 0);
	if (const Bitmap* frame = book.picture("map")) copy(map, *frame, { 0, 0, frame->width, frame->height }, {});
	// Made smaller the plain way, as the graphics cards of the time did it.
	for (int y = 0; y < kMapInside.y; ++y)
		for (int x = 0; x < kMapInside.x; ++x) {
			const std::uint8_t* p = view.pixel(x * kMapSeen.x / kMapInside.x, y * kMapSeen.y / kMapInside.y);
			std::copy(p, p + 4, map.pixel(x, y));
		}
	return map;
}

Bytes save_bitmap(const Bitmap& b)
{
	constexpr int kHeaders = 54;
	const std::size_t row = (static_cast<std::size_t>(b.width) * 3 + 3) / 4 * 4;
	BinaryWriter out;
	out.u8('B');
	out.u8('M');
	out.i32(static_cast<std::int32_t>(kHeaders + row * static_cast<std::size_t>(b.height)));
	out.i32(0);
	out.i32(kHeaders);
	out.i32(40);
	out.i32(b.width);
	out.i32(b.height);
	out.i16(1);
	out.i16(24);
	out.zeros(24);
	for (int y = b.height - 1; y >= 0; --y) {
		for (int x = 0; x < b.width; ++x) {
			const std::uint8_t* p = b.pixel(x, y);
			out.u8(p[2]);
			out.u8(p[1]);
			out.u8(p[0]);
		}
		out.zeros(row - static_cast<std::size_t>(b.width) * 3);
	}
	return out.take();
}

} // namespace blupi
