#include "render/pictures.h"

#include "core/one_of.h"
#include "render/ghost.h"

namespace blupi {
namespace {

// Sheets cut into equal cells.
struct Grid { Atlas atlas; Point cell; int columns; };
constexpr Grid kGrids[] = {
	{ Atlas::Button, { 40, 40 }, 6 },
	{ Atlas::Text, { 16, 16 }, 16 },
	{ Atlas::LittleText, { 16, 12 }, 16 },
};

// These follow the setting for scenery, all others that for backgrounds.
bool is_scenery(const std::string& name) { return name.starts_with("blupi") || name.starts_with("element") || name.starts_with("explo") || name.starts_with("object"); }

} // namespace

std::optional<std::string> file_of(Atlas atlas)
{
	switch (atlas) {
	case Atlas::Object: return "object";
	case Atlas::Blupi: return "blupi000";
	case Atlas::Blupi2: return "blupi001";
	case Atlas::Blupi3: return "blupi002";
	case Atlas::Blupi4: return "blupi003";
	case Atlas::Element: return "element";
	case Atlas::Explosion: return "explo";
	case Atlas::Button: return "button00";
	case Atlas::Gauge: return "jauge";
	case Atlas::Text: return "text";
	case Atlas::LittleText: return "little";
	default: return std::nullopt;
	}
}

std::optional<Sprite> sprite_place(const GameData& data, Atlas atlas, int sprite)
{
	if (sprite < 0) return std::nullopt;
	for (const Grid& g : kGrids) {
		if (g.atlas != atlas) continue;
		return Sprite{ Rect::at({ sprite % g.columns * g.cell.x, sprite / g.columns * g.cell.y }, g.cell.x, g.cell.y), {} };
	}
	const bool other_blupi = one_of(atlas, Atlas::Blupi2, Atlas::Blupi3, Atlas::Blupi4);
	const Sprite* s = data.sprite(other_blupi ? Atlas::Blupi : atlas, sprite);
	return s ? std::optional(*s) : std::nullopt;
}

void PictureBook::choose_colours(bool true_backgrounds, bool true_scenery)
{
	if (true_backgrounds == true_backgrounds_ && true_scenery == true_scenery_) return;
	true_backgrounds_ = true_backgrounds;
	true_scenery_ = true_scenery;
	raw_.clear();
	keyed_.clear();
	ghosts_.clear();
	++generation_;
}

const Bitmap* PictureBook::raw(const std::string& name)
{
	const auto found = raw_.find(name);
	if (found != raw_.end()) return found->second.get();
	std::optional<Bitmap> picture;
	const bool true_colour = is_scenery(name) ? true_scenery_ : true_backgrounds_;
	if (true_colour)
		if (const auto file = storage_.read(Folder::PicturesTrue, file_name::picture(name))) picture = load_bitmap(*file);
	if (!picture)
		if (const auto file = storage_.read(Folder::Pictures256, file_name::picture(name))) picture = load_bitmap(*file);
	auto& kept = raw_[name];            // Also when there is none: it is not looked for again.
	if (picture) kept = std::make_unique<Bitmap>(std::move(*picture));
	return kept.get();
}

const Bitmap* PictureBook::background(const std::string& name) { return raw(name); }

const Bitmap* PictureBook::picture(const std::string& name)
{
	const auto found = keyed_.find(name);
	if (found != keyed_.end()) return found->second.get();
	auto& kept = keyed_[name];
	if (const Bitmap* b = raw(name)) {
		kept = std::make_unique<Bitmap>(*b);
		make_blue_transparent(*kept);
	}
	return kept.get();
}

const Bitmap* PictureBook::ghost(Atlas blupi, int sprite)
{
	auto& kept = ghosts_[{ blupi, sprite }];
	if (kept) return kept.get();
	const Bitmap* objects = raw(*file_of(Atlas::Object));
	const Bitmap* sheet = raw(file_of(blupi).value_or("blupi000"));
	if (!objects || !sheet) return nullptr;
	kept = std::make_unique<Bitmap>(compose_ghost(data_, *objects, *sheet, blupi, sprite));
	return kept.get();
}

} // namespace blupi
