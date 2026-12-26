// Hanging on the bars under a ceiling.
#include "player/step.h"

namespace blupi {

void PlayerStep::hang_on_bar()
{
	if (b.mode != Mode::Hanging || !b.in_control) return;
	constexpr int kPause = 5;
	if (b.action == Action::Walk) {
		if (held(Key::Left)) goal.x -= 5;
		if (held(Key::Right)) goal.x += 5;
	}
	const Bar bar = bar_at(w, goal);
	if (bar == Bar::FloorBelow) {
		const Point floor{ goal.x, goal.y / kCell * kCell + kStandOffset };
		if (!blocked(w, body(w, floor))) {
			b.mode = Mode::OnFoot;
			b.start(Action::Stand);
			b.position = goal = floor;
		}
	}
	if ((held(Key::Down) && b.action_time > 5) || bar == Bar::None) {
		b.mode = Mode::OnFoot;
		b.airborne = true;
		b.action = Action::Air;
		b.velocity.y = 0;
		b.bar_pause = kPause;
		b.pending_gesture = Action::PhewHang;
		b.pending_time = 0;
	}
	if (wants_up() && !one_of(b.action, Action::Jump, Action::Turn)) b.start(Action::Jump);
	if (!wants_up() && b.action == Action::Jump) b.start(Action::Stand);
	if (at(Action::Jump, 10)) {
		b.mode = Mode::OnFoot;
		b.airborne = true;
		b.start(Action::Air);
		goal.y -= 2;
		b.velocity.y = -11;
		b.bar_pause = kPause;
		w.play(Sound::HangJump, goal);
	}
}

void PlayerStep::grab_bar()
{
	if (!b.in_control || b.mode != Mode::OnFoot || b.bar_pause != 0 || bar_at(w, b.position) != Bar::Hang) return;
	const Point p{ b.position.x, (b.position.y + 22) / kCell * kCell + kHangOffset };
	if (blocked(w, body(w, p))) return;
	b.position = p;
	b.mode = Mode::Hanging;
	b.airborne = false;
	b.start(Action::Stand);
	b.pending_gesture = Action::None;
	w.play(Sound::HangGrab, p);
}

} // namespace blupi
