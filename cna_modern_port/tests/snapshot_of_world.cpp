#include "snapshot_of_world.h"

#include <format>

using namespace blupi;

// The historical numbers of the window messages.
static int phase_number(Stage s) { return s == Stage::Play ? 1525 : s == Stage::PlayTest ? 1530 : 1526; }

static int historical_keys(Keys k)
{
	constexpr std::pair<Key, int> kKeys[] = { { Key::Left, 1 }, { Key::Right, 2 }, { Key::Up, 4 }, { Key::Down, 8 }, { Key::Jump, 16 }, { Key::Fire, 32 } };
	int bits = 0;
	for (const auto& [key, bit] : kKeys)
		if (k.has(key)) bits |= bit;
	return bits;
}

Keys keys_from_historical(int bits)
{
	Keys k;
	if (bits & 1) k.add(Key::Left);
	if (bits & 2) k.add(Key::Right);
	if (bits & 4) k.add(Key::Up);
	if (bits & 8) k.add(Key::Down);
	if (bits & 16) k.add(Key::Jump);
	if (bits & 32) k.add(Key::Fire);
	return k;
}

Snapshot snapshot_of(World& w)
{
	Snapshot s;
	using enum Snapshot::Field;
	const Player& b = w.player;
	const auto put = [&](Snapshot::Field fx, Snapshot::Field fy, Point p) { s[fx] = p.x; s[fy] = p.y; };
	s[seed] = static_cast<int>(w.random.state());
	s[time] = w.time; s[phase] = phase_number(w.stage); s[term] = w.progress.outcome; s[music] = w.mission.music; s[region] = w.mission.region; s[paused] = w.paused;
	put(camera_x, camera_y, w.camera.position); put(size_x, size_y, w.mission.size); s[keys] = historical_keys(w.keys); s[last_keys] = historical_keys(w.previous_keys);
	put(x, y, b.position); put(safe_x, safe_y, b.safe_place); s[action] = static_cast<int>(b.action); s[dir] = static_cast<int>(b.facing); s[phase_of_action] = b.action_time;
	put(speed_x, speed_y, b.velocity); s[icon] = b.sprite; s[channel] = static_cast<int>(b.atlas); put(vector_x, vector_y, b.lift_motion); s[lift] = b.lift;
	s[focus] = b.in_control; s[air] = b.airborne; s[helico] = b.mode == Mode::Helicopter; s[over] = b.mode == Mode::Hovercraft; s[jeep] = b.mode == Mode::Jeep;
	s[tank] = b.mode == Mode::Tank; s[skate] = b.mode == Mode::Skateboard; s[nage] = b.mode == Mode::Swimming; s[surf] = b.mode == Mode::Surfacing;
	s[vent] = b.in_wind; s[suspend] = b.mode == Mode::Hanging; s[jump_aie] = b.bumped_head;
	s[shield] = b.has(Power::Shield); s[power] = b.has(Power::Lollipop); s[cloud] = b.has(Power::Cloud); s[hide] = b.has(Power::Invisible); s[invert] = b.inverted;
	s[balloon] = b.mode == Mode::Balloon; s[ecrase] = b.mode == Mode::Crushed;
	s[pos_helico_x] = b.left_vehicle_at.x; put(pos_magic_x, pos_magic_y, b.trail_position); s[restart] = b.restart_at_safe_place; s[in_front] = b.in_front;
	s[bullet] = b.glue_ammo; s[cle] = b.door_keys; s[perso] = b.bombs; s[dynamite] = b.dynamite; s[no_barre] = b.bar_pause; s[time_shield] = b.power_time;
	s[time_fire] = b.fire_pause; s[time_no_asc] = b.lift_pause; s[time_mockery] = b.mock_pause; s[time_ouf] = b.pending_time;
	s[action_ouf] = static_cast<int>(b.pending_gesture); s[fifo_count] = b.safe_trail_length; s[level] = b.air;
	s[air_hidden] = !w.air_gauge.visible; s[air_type] = w.air_gauge.style; s[air_level] = w.air_gauge.level;
	s[power_hidden] = !w.power_gauge.visible; s[power_type] = w.power_gauge.style; s[power_level] = w.power_gauge.level;
	s[helico_high] = w.engines.helicopter_high; s[helico_low] = w.engines.helicopter_low; s[jeep_high] = w.engines.jeep_high; s[jeep_low] = w.engines.jeep_low;
	const Progress& p = w.progress;
	s[found_key] = p.found_golden_key; s[custom] = p.custom_mission; s[mission] = p.mission; s[lives] = p.lives; s[treasures] = p.treasures; s[total_treasures] = p.total_treasures;
	s[goal_phase] = p.goal_pause; put(scroll_x, scroll_y, w.camera.target); put(look_x, look_y, w.camera.look);
	s[voyage_icon] = w.flight.active() ? w.flight.sprite : -1;
	if (w.flight.active()) {
		s[voyage_channel] = static_cast<int>(w.flight.atlas); s[voyage_phase] = w.flight.time; s[voyage_total] = w.flight.duration;
		put(voyage_x1, voyage_y1, w.flight.start); put(voyage_x2, voyage_y2, w.flight.end);
	}
	s[shake] = static_cast<int>(w.camera.shake);
	if (w.camera.shake != Shake::None) s[shake_phase] = w.camera.shake_time;
	s[net_messages] = w.net.outbox.count();

	s.front = w.tiles.front_layer();
	s.back = w.tiles.back_layer();
	for (int cy = 0; cy < kMapSize; ++cy)
		for (int cx = 0; cx < kMapSize; ++cx) {
			const auto at = static_cast<std::size_t>(cy * CellMarks::kBytesPerRow + cx / 8);
			if (w.ball_path.marked({ cx, cy })) s.ball_path[at] = static_cast<std::uint8_t>(s.ball_path[at] | 1 << cx % 8);
			if (w.travel_path.marked({ cx, cy })) s.travel_path[at] = static_cast<std::uint8_t>(s.travel_path[at] | 1 << cx % 8);
		}
	for (int i = 0; i < EntityStore::size(); ++i) {
		const Entity& e = w.entities[i];
		s.entities[static_cast<std::size_t>(i)] = { static_cast<int>(e.kind), e.advance_ticks, e.return_ticks, e.wait_at_start, e.wait_at_end, e.start.x, e.start.y, e.end.x, e.end.y,
			e.position.x, e.position.y, static_cast<int>(e.leg), e.leg_time, e.clip_time, static_cast<int>(e.atlas), e.sprite, e.unused_in_file[0], e.unused_in_file[1] };
	}
	s.doors = p.doors;
	std::fill(s.doors.begin() + w.data.rules.doors, s.doors.end(), std::uint8_t{ 0 });       // The first game has a hundred.
	s.crates = w.crates;
	s.crate_stack = w.crate_stack;
	for (int i = 0; i < b.safe_trail_length; ++i) s.fifo.push_back({ b.safe_trail[static_cast<std::size_t>(i)].x, b.safe_trail[static_cast<std::size_t>(i)].y });
	for (std::size_t i = 0; i < 4; ++i) s.starts[i] = { w.mission.starts[i].position.x, w.mission.starts[i].position.y, static_cast<int>(w.mission.starts[i].facing) };
	for (std::size_t i = 0; i < s.others.size(); ++i) {
		const RemotePlayer& o = w.net.players[i];
		if (!o.visible()) continue;
		s.others[i] = { o.position.x, o.position.y, o.sprite, static_cast<int>(o.power), static_cast<int>(o.atlas), o.lift, o.time, o.velocity.x, o.velocity.y, o.ticks_since_packet };
	}
	s.title = w.mission.title;
	for (const SoundEvent& e : w.sounds) s.sounds.push_back({ static_cast<SoundCall::Kind>(e.kind), static_cast<int>(e.sound), e.position.x, e.position.y });
	w.sounds.clear();
	return s;
}

void forget_remains(Snapshot& s)
{
	for (Snapshot::Entity& e : s.entities) {
		if (e[Snapshot::Kind] == 0) e[Snapshot::ClipTime] = e[Snapshot::LegTime] = 0;
		if (e[Snapshot::StartX] == e[Snapshot::EndX] && e[Snapshot::StartY] == e[Snapshot::EndY] && e[Snapshot::Leg] == 0) e[Snapshot::Leg] = 1;
	}
}

std::vector<std::string> differences(const Snapshot& a, const Snapshot& b)
{
	std::vector<std::string> out;
	if (a == b) return out;
	static const char* const kNames[] = {
#define X(name) #name,
		SNAPSHOT_FIELDS(X)
#undef X
	};
	static const char* const kEntity[] = { "kind", "advance", "return", "wait_start", "wait_end", "start_x", "start_y", "end_x", "end_y", "x", "y", "leg", "leg_time", "clip_time",
		"atlas", "sprite", "unused1", "unused2" };
	for (std::size_t i = 0; i < Snapshot::kFields; ++i)
		if (a.values[i] != b.values[i]) out.push_back(std::format("{}: {} | {}", kNames[i], a.values[i], b.values[i]));
	for (std::size_t i = 0; i < a.entities.size(); ++i)
		for (std::size_t f = 0; f < 18; ++f)
			if (a.entities[i][f] != b.entities[i][f]) out.push_back(std::format("entity {} (kind {}|{}) {}: {} | {}", i, a.entities[i][0], b.entities[i][0], kEntity[f], a.entities[i][f], b.entities[i][f]));
	for (std::size_t i = 0; i < a.front.size(); ++i) {
		if (a.front[i] != b.front[i]) out.push_back(std::format("front tile {},{}: {} | {}", i / 100, i % 100, a.front[i], b.front[i]));
		if (a.back[i] != b.back[i]) out.push_back(std::format("back tile {},{}: {} | {}", i / 100, i % 100, a.back[i], b.back[i]));
	}
	if (a.ball_path != b.ball_path) out.push_back("ball_path");
	if (a.travel_path != b.travel_path) out.push_back("travel_path");
	if (a.doors != b.doors) out.push_back("doors");
	if (a.crates != b.crates) out.push_back("crates");
	if (a.crate_stack != b.crate_stack) out.push_back("crate_stack");
	if (a.fifo != b.fifo) out.push_back("fifo");
	if (a.starts != b.starts) out.push_back("starts");
	for (std::size_t i = 0; i < a.others.size(); ++i)
		for (std::size_t f = 0; f < a.others[i].size(); ++f)
			if (a.others[i][f] != b.others[i][f]) out.push_back(std::format("other player {} field {}: {} | {}", i, f, a.others[i][f], b.others[i][f]));
	if (a.title != b.title) out.push_back(std::format("title: {} | {}", a.title, b.title));
	if (a.sounds != b.sounds) {
		std::string line = "sounds:";
		for (const SoundCall& c : a.sounds) line += std::format(" {}/{}@{},{}", static_cast<int>(c.kind), c.sound, c.x, c.y);
		line += " |";
		for (const SoundCall& c : b.sounds) line += std::format(" {}/{}@{},{}", static_cast<int>(c.kind), c.sound, c.x, c.y);
		out.push_back(line);
	}
	return out;
}
