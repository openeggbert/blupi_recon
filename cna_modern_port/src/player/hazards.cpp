// The tiles that do something to Blupi.
#include "player/step.h"
#include "sim/flight.h"
#include "sim/progress.h"

namespace blupi {

void kill_player(World& w, Action how, std::optional<Action> or_so)
{
	Player& b = w.player;
	// In the first game there is one way to die, and the engines run on.
	const bool scenes = w.data.rules.death_scenes;
	if (!scenes) b.start(Action::BlownUp);
	else b.start(or_so && !w.random.coin() ? *or_so : how);
	b.in_control = false;
	b.restart_at_safe_place = false;
	lose_abilities(w);
	if (scenes) w.stop_engines();

	const Point here = w.to_view(b.position);
	if (b.action == Action::DeadAngel) {
		launch(w, Cargo::Angel, here, here - Point{ 0, 300 });
		w.play(Sound::Angel, b.position);
	} else if (b.action == Action::DeadLava) {
		launch(w, Cargo::Ghost, here, here - Point{ 0, 2000 });
		w.play(Sound::Angel, b.position);
	} else if (b.action == Action::DeadSaw) {
		for (int speed : { -70, 20, -20 }) w.spawn(EntityKind::InverterStart, b.position, speed, false);
		w.play(Sound::Saw, b.position);
	}
}

void PlayerStep::touch_fan()
{
	if (!break_fan(w, b.position)) return;
	if (b.in_control && vulnerable()) kill_player(w, Action::BlownUp, Action::DeadAngel);
	w.explode(EntityKind::ExplosionFan, b.position, Shake::HeavyBlast);
	w.stop_engines();
	w.play(Sound::Explosion, b.position);
}

void PlayerStep::enter_portal()
{
	if (b.action == Action::Bye || !b.in_control || portal_at(w, b.position) == -1) return;
	w.stop_engines();
	w.play(Sound::Bye, b.position);
	b.start(Action::Bye);
	b.in_control = false;
	b.in_front = true;
}

void PlayerStep::touch_deadly_tiles()
{
	if (is_death(b.action)) return;
	const auto kill = [&](Action how) {
		kill_player(w, how);
		b.restart_at_safe_place = true;
	};
	const bool armoured = b.mode == Mode::Hovercraft || drives(b.mode);

	if (in_lava(w, b.position) && vulnerable()) {
		kill(Action::DeadLava);
		align_to_floor();
		if (!w.data.rules.death_scenes) {
			b.airborne = false;
			w.stop_engines();
		}
		w.play(Sound::Fall, b.position);
	}
	if (in_slime_trap(w, b.position) && !armoured && vulnerable() && b.in_control) {
		kill(Action::Glued);
		b.airborne = true;
		w.spawn(EntityKind::Tentacle, b.position);
		w.play(Sound::Glue, b.position);
	}
	if (under_slime_drip(w, b.position, false) && !armoured && vulnerable() && b.in_control) {
		kill(Action::Glued);
		b.airborne = true;
		w.play(Sound::Glue, b.position);
	}
	if (in_saw(w, b.position) && !armoured && vulnerable() && b.in_control) {
		kill(Action::DeadSaw);
		b.in_front = true;
		b.airborne = true;
	}
	if (const auto cell = switch_at(w, b.position);
		cell && !armoured && b.mode != Mode::Balloon && b.mode != Mode::Skateboard && vulnerable() && b.in_control && b.free_to_board()) {
		flip_switch(w, *cell, w.tiles.front(*cell) == tile::kSwitchOn);
		b.start(Action::Switch);
		b.in_control = false;
		b.velocity = {};
		b.left_vehicle_at = b.position;
	}
	if (under_lightning(w, b.position)) {
		const Point cell = cell_of({ b.position.x + kPlayerSize / 2, b.position.y });
		thunder(w, cell);
		if (lightning_strikes(w, cell) && vulnerable()) {
			kill(Action::BlownUp);
			b.airborne = true;
			align_to_floor();
			w.play(Sound::Fall, b.position);
		}
	}
	if (under_crusher(w, b.position) && b.mode != Mode::Crushed && vulnerable() && b.in_control) {
		become(Mode::Crushed);
		w.play(Sound::Crush, b.position);
		burst(EntityKind::InverterStart, b.position);
		w.explode(EntityKind::ExplosionTransform, b.position, Shake::HeavyBlast);
	}
	touch_machines();
}

void PlayerStep::touch_machines()
{
	if (teleporter_at(w, b.position) != tile::kNone && !out_of_body(b.mode) && !b.airborne && b.in_control && b.free_to_board()) {
		b.start(Action::Teleport);
		b.velocity = {};
		b.in_control = false;
		b.position.x = b.position.x / kCell * kCell;
		w.play(Sound::Teleport, b.position);
		w.spawn(EntityKind::ExplosionTeleport, b.position - Point{ 0, 5 });
	}
	if (const auto cell = bridge_at(w, b.position); cell && b.in_control) w.spawn(EntityKind::CollapsingBridge, corner_of(*cell));

	if (const auto cell = locked_door_at(w, b.position)) {
		const int colour = w.tiles.front(*cell) - tile::kRedDoor;
		if (b.has_key(static_cast<DoorKey>(colour))) {
			open_door(w, *cell);
			b.door_keys &= ~(1 << colour);
			launch(w, static_cast<Cargo>(static_cast<int>(Cargo::UsedRedKey) + colour), door_key_place(DoorKey::Red), w.to_view(corner_of(*cell)));
		}
	}
}

} // namespace blupi
