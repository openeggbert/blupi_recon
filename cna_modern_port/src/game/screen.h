// One screen of the game: a picture with buttons, or the world itself.
#pragma once

#include "game/button.h"
#include "game/game.h"
#include "game/text_field.h"

#include <memory>
#include <string>
#include <vector>

namespace blupi {

// Where a screen writes.
class Page {
public:
	Page(DrawList& list, const Font& f, const Texts& t) : out(list), font(f), texts(t) {}

	void text(Point p, std::string_view s, TextStyle style = TextStyle::White) { draw_text(out, font, p, s, style); }
	void centred(Point p, std::string_view s, TextStyle style = TextStyle::White) { draw_text(out, font, p - Point{ text_width(font, s) / 2, 0 }, s, style); }

	DrawList& out;
	const Font& font;
	const Texts& texts;
};

class Screen {
public:
	Screen(Game& game, ScreenId id);
	virtual ~Screen() = default;

	virtual void draw(Page&) const {}
	virtual void act(Act, int /*index*/) {}
	virtual bool edit(KeyCode) { return false; }    // A key while something is being written.
	virtual bool key(KeyCode) { return false; }     // Any other, before it does what it does everywhere.
	virtual void type(char) {}
	virtual bool writes() const { return false; }
	virtual void tick() {}                          // After the world's.
	virtual bool mouse_down(const MouseState&) { return false; }    // Only beside the buttons.
	virtual void mouse_move(const MouseState&) {}
	virtual void mouse_up(const MouseState&) {}
	virtual void adjust(SceneOptions&) const {}     // How the world is shown.

	std::vector<Button>& buttons() { return buttons_; }
	const std::vector<Button>& buttons() const { return buttons_; }
	const ScreenLayout& layout() const { return layout_; }

protected:
	Button& button(const Command& c);
	Button& button(Act a, int index = 0) { return button({ a, index }); }
	void show_only(Act a, int chosen, int count);   // Selects one of several.

	Game& game_;
	const ScreenId id_;

private:
	const ScreenLayout& layout_;
	std::vector<Button> buttons_;
};

// A screen with a list of six rows a page, one of them chosen.
class ListScreen : public Screen {
public:
	ListScreen(Game& game, ScreenId id, Point first_row, std::size_t width);
	void act(Act a, int index) override;
	void draw(Page& page) const override;

protected:
	void set_items(std::vector<std::string> items);
	const std::vector<std::string>& items() const { return items_; }

private:
	static constexpr int kRows = 6;
	virtual void confirm(int chosen) = 0;
	void turn(int first);

	Point first_row_;
	std::size_t width_;
	std::vector<std::string> items_;
	int first_ = 0, chosen_ = 0;
};

std::unique_ptr<Screen> make_network_screen(Game& game, ScreenId id);
std::unique_ptr<Screen> make_screen(Game& game, ScreenId id);

// A long name cut to `length` letters.
std::string shortened(const std::string& s, std::size_t length);

} // namespace blupi
