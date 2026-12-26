#include "render/ghost.h"

namespace blupi {
namespace {

constexpr int kPatternBelow = 245, kPatternAbove = 237;     // Sprites of the object picture.

// As the original copied sprites: with `skip` those pixels stay as they were.
void copy(Bitmap& to, const Bitmap& from, const Sprite* sprite, bool (*skip)(const std::uint8_t*))
{
	if (!sprite) return;
	for (int y = 0; y < sprite->source.height(); ++y) {
		for (int x = 0; x < sprite->source.width(); ++x) {
			const int sx = sprite->source.left + x, sy = sprite->source.top + y;
			const int tx = sprite->offset.x + x, ty = sprite->offset.y + y;
			if (sx < 0 || sy < 0 || sx >= from.width || sy >= from.height || tx < 0 || ty < 0 || tx >= to.width || ty >= to.height) continue;
			const std::uint8_t* p = from.pixel(sx, sy);
			if (skip && skip(p)) continue;
			std::copy(p, p + 4, to.pixel(tx, ty));
		}
	}
}

} // namespace

Bitmap compose_ghost(const GameData& data, const Bitmap& objects, const Bitmap& blupi, Atlas blupi_atlas, int sprite)
{
	Bitmap out = Bitmap::filled(kGhostSize, kGhostSize, 0, 0, 255, 255);
	copy(out, objects, data.sprite(Atlas::Object, kPatternBelow), is_key_red);
	copy(out, blupi, data.sprite(blupi_atlas, sprite), nullptr);         // With the blue around him.
	copy(out, objects, data.sprite(Atlas::Object, kPatternAbove), is_key_red);
	make_blue_transparent(out);
	return out;
}

} // namespace blupi
