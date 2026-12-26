#include "game/button.h"

#include <algorithm>

namespace blupi {

namespace {
constexpr int kSize = 40, kStep = kSize - 1, kGap = 2;      // The entries of a menu overlap by one pixel.
}

Button::Button(const ButtonLayout& layout) : command_(layout.command), position_(layout.position), faces_(layout.faces), offered_(layout.faces.size()), face_when_disabled_(layout.face_when_disabled) { locked = layout.locked; }

int Button::width() const { return is_menu() && held_ ? kSize + kGap + kStep * static_cast<int>(offered_) : kSize; }

bool Button::contains(Point p) const { return works() && covers(p); }

bool Button::covers(Point p) const
{
	return p.x >= position_.x && p.x <= position_.x + width() && p.y >= position_.y && p.y <= position_.y + kSize;
}

int Button::tip_at(Point p) const
{
	if (hidden || (!enabled && !locked) || !covers(p) || faces_.empty()) return 0;
	int face = choice_;
	if (is_menu() && held_) {
		const int column = std::max((p.x - position_.x - kGap - 1) / kStep, 0);
		if (column > static_cast<int>(faces_.size())) return 0;
		if (column > 0) face = column - 1;
	}
	return faces_[static_cast<std::size_t>(face)].tip;
}

bool Button::press(Point p)
{
	if (!contains(p)) return false;
	held_ = true;
	look_ = Look::Pressed;
	return true;
}

bool Button::move(Point p)
{
	if (!works()) return false;
	const bool over = contains(p);
	if (held_) look_ = over || selected_ ? Look::Pressed : Look::Normal;
	else if (over) look_ = selected_ ? Look::PressedHovered : Look::Hovered;
	else look_ = selected_ ? Look::Pressed : Look::Normal;
	const int menu = position_.x + kSize + kGap;
	if (is_menu() && held_ && p.x > menu) choice_ = std::min((p.x - menu) / kStep, static_cast<int>(offered_) - 1);
	return held_;
}

bool Button::release(Point p)
{
	if (!works()) return false;
	const bool over = contains(p);
	held_ = false;
	look_ = selected_ ? Look::Pressed : Look::Normal;
	return over;
}

void Button::draw(DrawList& out) const
{
	if (hidden) return;
	const auto sprite = [&](int s, Point p) { if (s != kNoSprite) out.push_back(SpriteDraw{ Atlas::Button, s, p }); };
	sprite(static_cast<int>(locked ? Look::Locked : enabled ? look_ : Look::Disabled), position_);
	if (((!enabled || locked) && !face_when_disabled_) || faces_.empty()) return;
	sprite(faces_[static_cast<std::size_t>(choice_)].sprite, position_);
	if (!is_menu() || !held_) return;
	Point p = position_ + Point{ kSize + kGap, 0 };
	for (std::size_t i = 0; i < offered_; ++i, p.x += kStep) {
		sprite(static_cast<int>(static_cast<int>(i) == choice_ ? Look::Pressed : Look::Normal), p);
		sprite(faces_[i].sprite, p);
	}
}

} // namespace blupi
