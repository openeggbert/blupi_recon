// Magic, transformations, and losing them.
#include "player/step.h"

#include <cstdlib>

namespace blupi {

void lose_abilities(World& w)
{
	Player& b = w.player;
	b.mode = Mode::OnFoot;
	b.power = Power::None;
	b.inverted = false;
	b.bumped_head = false;
	b.pending_gesture = Action::None;
	w.air_gauge.visible = w.power_gauge.visible = false;
}

bool PlayerStep::runs_out(int ticks_per_step)
{
	if (b.power_time == 0) {
		w.power_gauge.visible = false;
		return true;
	}
	if (every(ticks_per_step)) w.power_gauge.set_level(--b.power_time);
	return false;
}

void PlayerStep::spend_powers()
{
	struct Fading { Power power; int warn_at; Sound warning; int ticks_per_step; };
	static constexpr Fading kFading[] = {
		{ Power::Shield, 10, Sound::ShieldStop, 5 },
		{ Power::Lollipop, 20, Sound::PowerStop, 3 },
		{ Power::Cloud, 25, Sound::CloudStop, 4 },
		{ Power::Invisible, 20, Sound::HideStop, 4 },
	};
	for (const Fading& f : kFading) {
		if (!b.has(f.power)) continue;
		if (b.power_time == f.warn_at) w.play(f.warning, b.position);
		if (runs_out(f.ticks_per_step)) b.power = Power::None;
		break;
	}
	if (b.inverted && runs_out(3)) {
		b.inverted = false;
		const Point p = b.position;
		w.spawn(EntityKind::InverterStop, p + Point{ 0, 100 }, -60, false);
		w.spawn(EntityKind::InverterStop, p - Point{ 0, 100 }, 60, false);
		w.spawn(EntityKind::InverterStop, p - Point{ 100, 0 }, 10, false);
		w.spawn(EntityKind::InverterStop, p + Point{ 100, 0 }, -10, false);
		w.play(Sound::InvertStop, goal);
	}
	if (b.mode == Mode::Balloon && runs_out(2)) {
		b.mode = Mode::OnFoot;
		w.spawn(EntityKind::ExplosionBalloon, b.position - Point{ 34, 34 });
		w.play(Sound::Spring, b.position);
	}
	if (b.mode == Mode::Crushed && runs_out(2)) {
		b.mode = Mode::OnFoot;
		b.airborne = true;
		burst(EntityKind::InverterStart, b.position);
		w.spawn(EntityKind::ExplosionTransform, b.position - Point{ 34, 34 });
		w.play(Sound::Spring, b.position);
	}
}

void PlayerStep::leave_trail()
{
	if (!b.has(Power::Lollipop) && !b.has(Power::Shield)) return;
	const Point d = b.position - b.trail_position;
	if (std::abs(d.x) + std::abs(d.y) < 40) return;
	// The first game had one kind of sparks for both.
	const EntityKind trail = b.has(Power::Lollipop) || !w.data.rules.second_game ? EntityKind::MagicTrail : EntityKind::ShieldTrail;
	if (w.spawn(trail, b.position, 0, false)) b.trail_position = b.position;
}

void PlayerStep::start_power(Power p)
{
	b.power = p;
	b.power_time = 100;
	b.trail_position = b.position;
	w.power_gauge.visible = true;
}

void PlayerStep::drop_hiding_powers()
{
	if (!b.has(Power::Cloud) && !b.has(Power::Invisible)) return;
	b.power = Power::None;
	w.power_gauge.visible = false;
}

// Into a balloon or a flat Blupi. The controls stay inverted if they were.
void PlayerStep::become(Mode m)
{
	b.start(Action::Stand);
	b.velocity = {};
	b.mode = m;
	b.airborne = b.bumped_head = false;
	start_power(Power::None);
	w.stop_engines();
}

} // namespace blupi
