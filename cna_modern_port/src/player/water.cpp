#include "player/step.h"

#include <algorithm>

namespace blupi {

void PlayerStep::swim()
{
	if (!in_water(b.mode) || !b.in_control) return;
	const bool diving = b.mode == Mode::Swimming;
	if (!b.on_lift()) {
		rise_or_sink(-5, 5, !diving ? -2 : b.action == Action::Stand ? -1 : 0);
		goal.y += b.velocity.y;
		if (!diving) {
			// The surface carries him.
			const int depth = (goal.y + kSurfaceDepth) % kCell;
			if (depth > 30) goal.y += kCell - depth;
		}
	}
	const int way = held(Key::Left) ? -1 : held(Key::Right) ? 1 : 0;
	steer(way, { .limit = 8, .friction = 2 });
	const std::vector<int>& strokes = diving ? w.data.swim_speed : w.data.surface_speed;
	const auto stroke = static_cast<std::size_t>(b.action_time / 2) % strokes.size();
	goal.x += b.velocity.x * strokes[stroke] / (diving ? 7 : 10);
	if (diving) breathe();
}

void PlayerStep::breathe()
{
	if (const int t = w.time % w.data.rules.bubble_cycle; t == 0 || t == w.data.rules.second_bubbles) make_bubbles();
	if (!every(5)) return;
	if (vulnerable()) --b.air;
	if (b.air == 25) w.air_gauge.style = 1;
	w.air_gauge.set_level(b.air);
	if (b.air != 0) return;
	b.start(Action::Drown);
	b.in_control = false;
	b.airborne = false;
	b.restart_at_safe_place = true;
	lose_abilities(w);
	w.play(Sound::Drown, goal);
}

// Bubbles rise as long as there is water above.
void PlayerStep::make_bubbles()
{
	w.play(Sound::Bubbles, goal);
	const Point p = goal - Point{ 0, 20 };
	int cells = -1;
	for (Point up = p; up.y > 0; up.y -= kCell) {
		if (!tile::is_one_of(w.tiles.front_at({ up.x + 16, up.y }), tile::kWater, tile::kWaterSurface)) break;
		++cells;
	}
	if (cells <= 0) return;
	const int slot = w.entities.allocate();
	if (slot == kNobody) return;
	Entity& e = w.entities[slot];
	e.kind = EntityKind::Bubbles;
	e.stay_at(p);
	e.end.y -= cells * kCell;
	e.advance_ticks = static_cast<std::int16_t>(cells * 10);
	e.leg = Leg::Advance;
	animate(w, slot);
}

void PlayerStep::enter_and_leave_water()
{
	if (out_of_body(b.mode) || !b.in_control) return;
	Point& p = b.position;
	const auto stop_and_splash = [&] {
		b.start(Action::Stand);
		b.velocity = {};
		splash();
	};
	if (!in_water(b.mode) && at_water_surface(w, p)) {
		w.camera.look = {};
		b.airborne = false;
		b.mode = Mode::Surfacing;
		stop_and_splash();
		if (b.on_lift()) {
			p.y -= 10;
			b.lift = kNobody;
		}
		if (b.has(Power::Cloud)) drop_hiding_powers();
	}
	if (b.mode != Mode::Swimming && !at_water_surface(w, p) && under_water(w, p)) {
		if (b.mode != Mode::Surfacing) stop_and_splash();
		b.airborne = false;
		b.mode = Mode::Swimming;
		b.air = 100;
		w.air_gauge = { true, 2, b.air };
	}
	if (b.mode == Mode::Swimming && at_water_surface(w, p)) {
		b.airborne = false;
		b.mode = Mode::Surfacing;
		w.play(Sound::Surface, p);
		w.air_gauge.visible = false;
	}
	const int height = p.y % kCell;
	const bool at_shore = height == kCell - kSurfaceDepth || height == kCell / 2;
	if (in_water(b.mode) && at_shore && out_of_water(w, p - Point{ 0, kPlayerSize }) && held(Key::Jump)) {
		leave_water(Action::Air, { 0, power_or(-16, -12) }, true);
		paddle();
		w.play(Sound::JumpLow, p);
	}
	if (in_water(b.mode) && out_of_water(w, p)) {
		if (b.velocity.y < 0 && !b.on_lift()) {
			p = came_from;
		} else {
			if (b.velocity.y < 0) {
				b.lift = kNobody;
				p.y -= 10;
				leave_water(Action::Air, { 0, -10 }, true);
			} else if (b.velocity.y > 0) {
				p.y += 30;
				leave_water(Action::Air, {}, false);
			} else {
				p.y -= 10;
				leave_water(Action::Stand, {}, false);
			}
			w.play(Sound::JumpLow, p);
		}
	}
	if (in_water(b.mode) && b.pending_gesture != Action::PhewWater) {
		b.pending_gesture = Action::PhewWater;
		b.pending_time = 0;
	}
}

void PlayerStep::leave_water(Action a, Point velocity, bool airborne)
{
	b.mode = Mode::OnFoot;
	b.start(a);
	b.velocity = velocity;
	b.airborne = airborne;
	w.air_gauge.visible = false;
}

// Only one splash at a time.
void PlayerStep::splash()
{
	if (std::ranges::contains(w.entities, EntityKind::Splash, &Entity::kind)) return;
	const Point p = b.position - Point{ 0, 45 };
	w.play(Sound::Splash, p);
	w.spawn(EntityKind::Splash, p);
}

void PlayerStep::paddle()
{
	if (std::ranges::contains(w.entities, EntityKind::SmallSplash, &Entity::kind)) return;
	const Point p = b.position + Point{ forward(5), -45 };
	w.play(Sound::SmallSplash, p);
	w.spawn(EntityKind::SmallSplash, p);
}

} // namespace blupi
