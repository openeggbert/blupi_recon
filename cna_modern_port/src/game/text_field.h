// One line of text being typed, with a cursor and a selection.
#pragma once

#include "game/input.h"
#include "render/draw_list.h"

#include <string>

namespace blupi {

class TextField {
public:
	static constexpr std::size_t kMaxLength = 40;

	// The first `selected` letters are selected; the first typed letter replaces them.
	void set(std::string text, std::size_t selected);
	void set(std::string text) { const auto all = text.size(); set(std::move(text), all); }
	void clear() { set({}); }
	const std::string& text() const { return text_; }

	void type(char c);                          // Windows-1252.
	bool key(KeyCode k);                        // False: the key is not for typing.
	void tick() { ++blink_; }
	void draw(DrawList& out, const Font& font, Point middle) const;

private:
	bool delete_selected();

	std::string text_;
	std::size_t start_ = 0, end_ = 0;           // The selection; the cursor is at its end.
	int blink_ = -1;                            // Ticks since the last key; the next one is 0.
};

} // namespace blupi
