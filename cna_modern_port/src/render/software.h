// A picture made from a draw list by the processor alone: for pictures in
// files, for tests, and to say what a renderer on a graphics card must show.
#pragma once

#include "render/draw_list.h"
#include "render/pictures.h"

namespace blupi {

struct Frame {
	const DrawList* list = nullptr;
	std::string background;                 // The picture that Atlas::Background means.
	const Bitmap* map = nullptr;            // What MapDraw shows.
};

// Draws into `target`, which is as large as the picture of the game.
void render(Bitmap& target, const Frame& frame, PictureBook& book);

// A picture stretched into a place, as the films were.
void render_stretched(Bitmap& target, const Bitmap& picture, const Rect& place);

// The small picture of a mission: its scene in the frame for it.
Bitmap render_map(const DrawList& scene, const std::string& background, PictureBook& book);

// As a Windows bitmap file.
Bytes save_bitmap(const Bitmap& b);

} // namespace blupi
