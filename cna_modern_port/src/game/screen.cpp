#include "game/screen.h"

#include <format>
#include <stdexcept>

namespace blupi {

Screen::Screen(Game& game, ScreenId id) : game_(game), id_(id), layout_(ScreenLayouts::of_rules(game.world.data.rules).of(id))
{
	for (const ButtonLayout& b : layout_.buttons) buttons_.emplace_back(b);
}

Button& Screen::button(const Command& c)
{
	for (Button& b : buttons_)
		if (b.command() == c) return b;
	const auto* act = std::get_if<Act>(&c.what);
	throw std::logic_error(std::format("screen {} without the button {} {} of screens.json", static_cast<int>(id_), act ? static_cast<int>(*act) : -1, c.index));
}

void Screen::show_only(Act a, int chosen, int count)
{
	for (int i = 0; i < count; ++i) button(a, i).select(i == chosen);
}

std::string shortened(const std::string& s, std::size_t length) { return s.size() < length ? s : s.substr(0, length) + "..."; }

} // namespace blupi
