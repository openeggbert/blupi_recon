// What is written over the world: counters, gauges, hints, messages.
#include "render/scene.h"

#include "sim/flight.h"

#include <format>

namespace blupi {
namespace {

constexpr int kGaugeWidth = 124, kGaugeHeight = 22;

void gauge(DrawList& out, const Gauge& g, Point p)
{
	if (!g.visible) return;
	const int filled = g.level * (kGaugeWidth - 10) / 100;
	out.push_back(PictureDraw{ Atlas::Gauge, { 0, 0, kGaugeWidth, kGaugeHeight }, p });
	if (filled > 0) out.push_back(PictureDraw{ Atlas::Gauge, { 0, kGaugeHeight * g.style, 6 + filled, kGaugeHeight * (g.style + 1) }, p });
}

const TutorialHint* hint_for(const World& w)
{
	if (!w.in_training()) return nullptr;
	const Point cell = cell_of(w.allowed_in_training(w.player.position) + Point{ kPlayerSize / 2, kPlayerSize / 2 });
	for (const TutorialHint& h : w.data.tutorial) {
		const bool here = tile::within(cell.x, h.first_column, h.last_column) && tile::within(cell.y, h.first_row, h.last_row);
		if (here && (!h.treasures || *h.treasures == w.progress.treasures)) return &h;
	}
	return nullptr;
}

void counters(DrawList& out, const World& w)
{
	const Font& font = w.data.font;
	const Player& b = w.player;
	const auto element = [&](int sprite, Point p) { out.push_back(SpriteDraw{ Atlas::Element, sprite, p }); };
	const Rules& rules = w.data.rules;
	for (int i = 0; i < w.progress.lives; ++i) out.push_back(SpriteDraw{ w.player_atlas(), 48, rules.lives_place + Point{ 16 * i, 0 } });
	for (int i = 0; i < b.glue_ammo; ++i) element(176, rules.glue_place + Point{ rules.glue_step * i, 0 });
	if (b.bombs > 0) {
		out.push_back(SpriteDraw{ Atlas::Button, w.bomb_icon(), rules.bomb_counter });
		draw_text(out, font, rules.bomb_text_place, std::format("= {}", b.bombs));
	}
	if (b.dynamite > 0) element(252, kDynamitePlace);
	constexpr std::pair<DoorKey, int> kKeys[] = { { DoorKey::Red, 215 }, { DoorKey::Green, 222 }, { DoorKey::Blue, 229 } };
	for (const auto& [key, sprite] : kKeys)
		if (b.has_key(key)) element(sprite, door_key_place(key));
	const bool in_a_hall = w.progress.mission == 1 || (w.progress.mission % 10 == 0 && !rules.counts_treasures_in_worlds);
	if (!in_a_hall || w.progress.custom_mission) draw_text(out, font, Point{ 590, 452 }, std::format("{}/{}", w.progress.treasures, w.progress.total_treasures));
}

} // namespace

void draw_status(DrawList& out, const World& w, const Placement& place, const SceneOptions& options)
{
	const Font& font = options.font ? *options.font : w.data.font;
	constexpr Point kStageTitle{ 200, 460 }, kHint{ 360, 460 };
	if (w.building()) {
		draw_text(out, font, kStageTitle, options.text(text_id::kBuilding), TextStyle::Gold);
	} else {
		for (std::size_t i = 0; i < w.notices.size(); ++i) draw_text(out, font, Point{ 10, 10 + static_cast<int>(i) * font.line_height }, w.notices[i]);
		counters(out, w);
		gauge(out, w.air_gauge, w.data.rules.air_gauge_place);
		gauge(out, w.power_gauge, w.data.rules.power_gauge_place);
		if (const TutorialHint* h = hint_for(w)) draw_centred(out, font, kHint, options.text(h->text + (w.played_with_pad ? text_id::kTutorialWithJoystick : 0)));
		if (w.stage == Stage::PlayTest) draw_text(out, font, kStageTitle, options.text(text_id::kTesting), TextStyle::Gold);
	}
	if (w.flight.visible()) out.push_back(SpriteDraw{ w.flight.atlas, w.flight.sprite, place.flight });
}

} // namespace blupi
