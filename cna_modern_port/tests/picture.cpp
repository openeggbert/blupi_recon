#include "picture.h"

#include <algorithm>
#include <format>
#include <tuple>

using namespace blupi;

namespace {

constexpr int kMapSheet = 8;            // Where it kept the small picture of a mission.
constexpr int kGhostSheet = 14;         // Where the original put Blupi's shape together.

std::vector<DrawCall> as_calls(const DrawList& list)
{
	std::vector<DrawCall> out;
	const auto at = [](float v) { return static_cast<int>(v); };
	for (const DrawCommand& c : list) {
		if (const auto* s = std::get_if<SpriteDraw>(&c)) out.push_back({ DrawCall::Icon, static_cast<int>(s->atlas), s->sprite, at(s->position.x), at(s->position.y) });
		if (const auto* p = std::get_if<PictureDraw>(&c))
			out.push_back({ DrawCall::Part, static_cast<int>(p->atlas), 0, at(p->position.x), at(p->position.y), p->source.left, p->source.top, p->source.right, p->source.bottom });
		if (const auto* g = std::get_if<GhostlyDraw>(&c)) out.push_back({ DrawCall::Icon, kGhostSheet, 0, at(g->position.x), at(g->position.y) });
		if (const auto* m = std::get_if<MapDraw>(&c)) out.push_back({ DrawCall::Icon, kMapSheet, 0, at(m->position.x), at(m->position.y) });
	}
	return out;
}

// Only what lies in the picture, cut to it.
std::vector<DrawCall> visible(const GameData& data, const std::vector<DrawCall>& calls)
{
	std::vector<DrawCall> out;
	const Rect screen{ 0, 0, kViewWidth, kViewHeight };
	for (std::size_t i = 0; i < calls.size(); ++i) {
		DrawCall c = calls[i];
		if (c.kind == DrawCall::Part) {
			const int left = std::max({ -c.x, -c.left, 0 }), top = std::max({ -c.y, -c.top, 0 });       // The demo of June 1998 looked beside the background.
			c.x += left; c.y += top; c.left += left; c.top += top;
			c.right = std::min(c.right, c.left + kViewWidth - c.x);
			c.bottom = std::min(c.bottom, c.top + kViewHeight - c.y);
			if (c.left < c.right && c.top < c.bottom) out.push_back(c);
			continue;
		}
		// The three steps that put the invisible Blupi together.
		if (c.icon == 0xf5 && c.x == 0 && c.y == 0 && i + 3 < calls.size() && calls[i + 3].channel == kGhostSheet) {
			i += 2;
			continue;
		}
		if (const auto atlas = static_cast<Atlas>(c.channel); one_of(atlas, Atlas::Object, Atlas::Element, Atlas::Explosion, Atlas::Blupi, Atlas::Blupi2, Atlas::Blupi3, Atlas::Blupi4)) {
			const Sprite* s = data.sprite(atlas, c.icon);
			if (!s || !Rect::at(Point{ c.x, c.y } + s->offset, s->source.width(), s->source.height()).overlaps(screen)) continue;
		} else if (c.icon < 0) {
			continue;
		}
		out.push_back(c);
	}
	return out;
}

std::string words(const DrawCall& c)
{
	return std::format("{} {}/{} at {},{} [{},{},{},{}]", c.kind == DrawCall::Part ? "part" : "icon", c.channel, c.icon, c.x, c.y, c.left, c.top, c.right, c.bottom);
}

} // namespace

std::vector<std::string> compare_pictures(const GameData& data, const std::vector<DrawCall>& old, const DrawList& list, bool in_order)
{
	auto a = visible(data, old), b = visible(data, as_calls(list));
	// On its build screen the first game draws a fifth starting place, which
	// there is none: whatever follows the four in memory, with a fifth badge.
	const auto fifth_badge = [](const DrawCall& c) { return c.kind != DrawCall::Part && c.channel == 4 && c.icon == 124; };
	if (!data.rules.second_game && std::ranges::any_of(a, fifth_badge))
		std::erase_if(a, [&](const DrawCall& c) { return fifth_badge(c) || (c.kind != DrawCall::Part && c.channel == 14); });
	if (!in_order) {
		const auto background = [](const DrawCall& c) { return c.kind == DrawCall::Part && (c.channel == 0 || c.channel == static_cast<int>(Atlas::Background)); };
		const auto key = [](const DrawCall& c) { return std::tuple(c.y, c.x, c.channel, c.icon); };
		for (auto* v : { &a, &b }) {
			std::erase_if(*v, background);
			std::ranges::sort(*v, {}, key);
		}
	}
	std::vector<std::string> out;
	if (a == b) return out;
	for (std::size_t i = 0; i < std::max(a.size(), b.size()); ++i) {
		if (i < a.size() && i < b.size() && a[i] == b[i]) continue;
		for (std::size_t k = i; k < i + 4; ++k) out.push_back(std::format("picture {}: {} | {}", k, k < a.size() ? words(a[k]) : "-", k < b.size() ? words(b[k]) : "-"));
		break;
	}
	return out;
}

std::vector<std::string> draw_and_compare(Oracle& old, World& w, const SceneOptions& given)
{
	SceneOptions options = given;
	options.text = [](int id) { return std::format("text {}", id); };
	old.draw();
	w.begin_frame();
	DrawList list;
	const Placement place = Placement::of(w);
	draw_world(list, w, place, options);
	draw_status(list, w, place, options);
	w.finish_frame();

	return compare_pictures(w.data, old.drawn(), list);
}
