// What ends a journey, a life or a mission.
#include "player/step.h"
#include "sim/flight.h"
#include "sim/progress.h"

#include <algorithm>

namespace blupi {

void PlayerStep::finish_teleporting()
{
	if (at(Action::Teleport, 128)) {
		if (const auto exit = teleporter_exit(w, b.position)) {
			b.position = *exit;
			w.spawn(EntityKind::MagicTrail, *exit, 20, false);
			w.spawn(EntityKind::MagicTrail, *exit, -20, false);
		}
		b.in_control = true;
		b.left_vehicle_at = b.position;
	}
	if (at(Action::Switch, 10)) b.stand_in_control();
}

void PlayerStep::finish_dying()
{
	struct Death { Action action; int ticks; };
	const Death kDeaths[] = {
		{ Action::BlownUp, 70 }, { Action::DeadAngel, 100 }, { Action::DeadLava, 70 }, { Action::DeadSaw, 110 },
		{ Action::Dead5, 90 }, { Action::Dead6, 90 }, { Action::Dead7, 90 }, { Action::Dead8, 90 },
		{ Action::Drown, 90 }, { Action::Glued, w.data.rules.glued_ticks }, { Action::Electrocuted, 90 },
	};
	if (!std::ranges::any_of(kDeaths, [&](const Death& d) { return at(d.action, d.ticks); })) return;
	if (w.progress.lives > 0) {
		b.start(Action::Hidden);
		b.sprite = kNoSprite;
		if (b.restart_at_safe_place || w.net.active) b.position = b.safe_place;
		launch(w, Cargo::Life, life_icon_place(w.progress.lives), b.position - w.view_around(b.position));
		w.net.news.push_back(PlayerNews::Died);
	} else {
		lose_game(w);
		w.net.news.push_back(PlayerNews::Lost);
	}
	if (w.data.rules.second_game) b.in_front = false;        // The first game left him in front.
}

void PlayerStep::win_when_left_alone()
{
	if (!w.net.active || b.action == Action::Win || std::ranges::count(w.net.players, true, &RemotePlayer::present) >= 2) return;
	w.stop_engines();
	w.play(Sound::GoalReached, b.position);
	lose_abilities(w);
	b.start(Action::Win);
	b.in_control = false;
	b.in_front = true;
	b.airborne = b.in_wind = false;
	w.net.news.push_back(PlayerNews::LeftAlone);
}

void PlayerStep::fall_out_of_world()
{
	const int bottom = w.mission.size.y == 0 ? kViewHeight : kMapPixels;
	const int y = b.position.y;
	if (y > bottom && y <= bottom + 40) w.play(Sound::Fall, b.position);
	if (y > bottom + 1000) {
		lose_game(w);
		w.net.news.push_back(PlayerNews::Lost);
	}
}

void PlayerStep::leave_mission()
{
	if (at(Action::Win, 70)) finish_mission(w);
	if (!at(Action::Bye, 50)) return;
	const int portal = portal_at(w, b.position);
	if (portal == -1) return;
	constexpr int kHall = 1;
	const int final_world = w.data.rules.last_mission;
	if (w.progress.mission == kHall) w.progress.outcome = portal * 10;
	else if (portal == final_world) w.progress.outcome = kHall;
	else w.progress.outcome = w.progress.mission / 10 * 10 + portal;
}

// The sound of a gesture ends when it is interrupted.
void PlayerStep::stop_mocking()
{
	if (b.action == previous_action) return;
	std::optional<Sound> sound;
	if (one_of(previous_action, Action::Mock, Action::MockBack)) sound = Sound::Mock;
	if (previous_action == Action::MockCreature) sound = Sound::Scared;
	if (!sound) return;
	w.stop(*sound);
	w.net.outbox.push({ WorldEvent::Kind::SoundStopped, 0, 0, 0, static_cast<std::int16_t>(*sound) });
}

} // namespace blupi
