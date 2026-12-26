// A button of a screen; those with several faces open a menu to the right
// while they are held.
#pragma once

#include "game/screen_layout.h"
#include "render/draw_list.h"

namespace blupi {

class Button {
public:
	explicit Button(const ButtonLayout& layout);

	const Command& command() const { return command_; }
	bool enabled = true, hidden = false;
	bool locked = false;                    // Not in this edition; its tip says so.

	void select(bool on) { selected_ = on; look_ = on ? Look::Pressed : Look::Normal; }
	bool selected() const { return selected_; }

	// The face shown, which is the chosen entry of a menu.
	int choice() const { return choice_; }
	void choose(int face) { choice_ = face; }
	void offer_only(std::size_t count) { offered_ = count; }        // The rest of the menu is not for everyone.
	void set_sprite(int sprite) { faces_.assign(1, { sprite, tip_of_first() }); offered_ = 1; }

	bool contains(Point p) const;
	int tip_at(Point p) const;                                      // A text; 0 = none.

	// The mouse. release() says whether the button was pressed.
	bool press(Point p);
	bool move(Point p);                                             // True while it is held.
	bool release(Point p);

	void draw(DrawList& out) const;

private:
	enum class Look { Normal = 0, Pressed = 1, Hovered = 2, PressedHovered = 3, Disabled = 4, Locked = 5 };

	bool works() const { return enabled && !hidden && !locked; }
	bool covers(Point p) const;
	bool is_menu() const { return offered_ > 1; }
	int width() const;
	int tip_of_first() const { return faces_.empty() ? 0 : faces_.front().tip; }

	Command command_;
	Point position_;
	std::vector<ButtonFace> faces_;
	std::size_t offered_;
	int choice_ = 0;
	bool selected_ = false, held_ = false, face_when_disabled_ = false;
	Look look_ = Look::Normal;
};

} // namespace blupi
