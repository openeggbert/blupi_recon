#include "game/text_field.h"

#include <algorithm>

namespace blupi {

void TextField::set(std::string text, std::size_t selected)
{
	text_ = std::move(text);
	start_ = 0;
	end_ = selected;
	blink_ = -1;
}

bool TextField::delete_selected()
{
	if (start_ == end_) return false;
	text_.erase(start_, end_ - start_);
	end_ = start_;
	return true;
}

void TextField::type(char c)
{
	if (static_cast<unsigned char>(c) < ' ') return;
	delete_selected();
	if (text_.size() >= kMaxLength) return;
	text_.insert(start_, 1, c);
	end_ = ++start_;
	blink_ = -1;
}

bool TextField::key(KeyCode k)
{
	const auto move_to = [this](std::size_t place) {
		start_ = end_ = place;
		blink_ = -1;
		return true;
	};
	switch (k) {
	case KeyCode::Backspace:
		if (delete_selected() || start_ == 0) return false;
		text_.erase(start_ - 1, 1);
		return move_to(start_ - 1);
	case KeyCode::Delete:
		if (delete_selected() || start_ == text_.size()) return false;
		text_.erase(start_, 1);
		return move_to(start_);
	case KeyCode::Left: return move_to(start_ == 0 ? 0 : start_ - 1);
	case KeyCode::Right: return move_to(std::min(end_ + 1, text_.size()));
	case KeyCode::Up:
	case KeyCode::Home: return move_to(0);
	case KeyCode::Down:
	case KeyCode::End: return move_to(text_.size());
	default: return false;
	}
}

void TextField::draw(DrawList& out, const Font& font, Point middle) const
{
	Point p = middle - Point{ text_width(font, text_) / 2, 0 };
	const auto part = [&](std::string_view text, TextStyle style) {
		draw_text(out, font, p, text, style);
		p.x += text_width(font, text);
	};
	const std::string_view all = text_;
	constexpr int kBlinkTicks = 16;
	part(all.substr(0, start_), TextStyle::White);
	part(all.substr(start_, end_ - start_), TextStyle::Slim);
	if (blink_ % kBlinkTicks < kBlinkTicks / 2) draw_text(out, font, p, "|");
	part(all.substr(end_), TextStyle::White);
}

} // namespace blupi
