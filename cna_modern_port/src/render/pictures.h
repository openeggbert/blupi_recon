// The pictures of the installed game: which file belongs to what, where a
// sprite lies in it, and the pictures themselves, read when first needed.
#pragma once

#include "data/game_data.h"
#include "files/bitmap.h"
#include "game/storage.h"
#include "render/draw_list.h"

#include <map>
#include <memory>
#include <optional>
#include <string>

namespace blupi {

// The file of an atlas; nothing for those that have none of their own.
std::optional<std::string> file_of(Atlas atlas);

// Where a sprite lies in its picture, and how far from its place it is drawn.
std::optional<Sprite> sprite_place(const GameData& data, Atlas atlas, int sprite);

inline constexpr Point kMapSize2D{ 208, 160 };      // The frame around the small picture of a mission,
inline constexpr Point kMapInside{ 206, 158 };      // and the picture in it,
inline constexpr Point kMapSeen{ 522, 400 };        // which shows this much of the view.

class PictureBook {
public:
	PictureBook(Storage& storage, const GameData& data) : storage_(storage), data_(data) {}

	// Backgrounds and scenery exist with 256 colours and in true colour.
	void choose_colours(bool true_backgrounds, bool true_scenery);
	bool true_backgrounds() const { return true_backgrounds_; }
	bool true_scenery() const { return true_scenery_; }
	int generation() const { return generation_; }         // Grows when everything has to be read again.

	const Bitmap* picture(const std::string& name);         // Blue made see-through.
	const Bitmap* background(const std::string& name);      // As it is.
	const Bitmap* ghost(Atlas blupi, int sprite);
	const GameData& data() const { return data_; }

private:
	const Bitmap* raw(const std::string& name);

	Storage& storage_;
	const GameData& data_;
	bool true_backgrounds_ = true, true_scenery_ = true;
	int generation_ = 0;
	std::map<std::string, std::unique_ptr<Bitmap>> raw_, keyed_;
	std::map<std::pair<Atlas, int>, std::unique_ptr<Bitmap>> ghosts_;
};

} // namespace blupi
