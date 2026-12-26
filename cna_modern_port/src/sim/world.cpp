#include "sim/world.h"

#include "entity/systems.h"
#include "player/player_step.h"
#include "sim/flight.h"
#include "sim/tile_rules.h"

#include <cstdlib>

namespace blupi {
namespace {

WorldEvent entity_event(WorldEvent::Kind kind, EntityKind entity, Point p, int speed)
{
	return { kind, static_cast<std::int8_t>(speed), static_cast<std::int16_t>(p.x), static_cast<std::int16_t>(p.y), static_cast<std::int16_t>(entity) };
}

// Glue balls take the first slots, so that they hit before others move.
void put_ball_first(World& w, int slot)
{
	if (slot == 0 || w.entities[slot].kind != EntityKind::GlueBall) return;
	int first = 0;
	while (w.entities[first].kind == EntityKind::GlueBall)
		if (++first == EntityStore::size()) return;
	if (first > slot) return;
	std::swap(w.entities[first], w.entities[slot]);
	if (w.entities[first].kind == EntityKind::Crate || w.entities[slot].kind == EntityKind::Crate) find_crates(w);
}

} // namespace

Keys mirrored(Keys k)
{
	const bool left = k.has(Key::Left), right = k.has(Key::Right);
	if (left) { k.remove(Key::Left); k.add(Key::Right); }
	if (right) { k.remove(Key::Right); k.add(Key::Left); }
	return k;
}

World::World(const GameData& d) : data(d)
{
	clear();
	new_game();
}

void World::new_game()
{
	progress.lives = 3;
	progress.doors.fill(1);
}

void World::clear()
{
	mission = {};
	mission.starts.fill({ { 194, 198 }, Facing::Right });
	camera.position = {};
	camera.shake = Shake::None;
	camera.target = mission.starts[0].position;
	camera.look = {};
	tiles.clear();
	tiles.set_front({ 3, 4 }, 40);
	tiles.set_front({ 4, 4 }, 38);
	tiles.set_front({ 5, 4 }, 39);
	ball_path.clear();
	travel_path.clear();

	for (Entity& e : entities) e.remove();
	const auto put = [&](int slot, EntityKind kind, Point p, std::int16_t sprite) {
		const auto kept = entities[slot].unused_in_file;        // The original left them as the last mission had them.
		entities[slot] = { .kind = kind, .advance_ticks = 1, .return_ticks = 1, .start = p, .end = p, .position = p, .leg = Leg::WaitAtStart, .atlas = Atlas::Element, .sprite = sprite };
		entities[slot].unused_in_file = kept;
	};
	put(0, EntityKind::Treasure, { 258, 196 }, 0);
	put(1, EntityKind::Goal, { 322, 196 }, 29);

	player = {};
	player.safe_place = mission.starts[0].position;

	progress.treasures = 0;
	progress.total_treasures = 1;
	progress.goal_pause = 0;
	progress.outcome = 0;
}

void World::prepare_play(bool test)
{
	if (test) progress.lives = 3;
	if (net.active) progress.lives = 10;
	const StartPlace& start = mission.starts[net.active ? static_cast<std::size_t>(net.team) : 0];

	Player& b = player;
	b.position = b.safe_place = start.position;
	b.facing = start.facing;
	b.sprite = b.faces_left() ? 4 : 0;
	b.stand_in_control();
	if (b.mode != Mode::Skateboard) b.mode = Mode::OnFoot;
	b.power = Power::None;
	b.airborne = b.bumped_head = b.inverted = b.in_front = false;
	b.pending_gesture = Action::None;
	b.lift_pause = b.mock_pause = b.bar_pause = b.fire_pause = 0;
	b.glue_ammo = b.door_keys = b.bombs = b.dynamite = 0;
	b.left_vehicle_at.x = -1;
	b.safe_trail_length = 0;

	progress.treasures = progress.total_treasures = 0;
	for (Entity& e : entities) {
		using enum EntityKind;
		if (e.kind == Treasure) ++progress.total_treasures;
		e.rewind();
		if (one_of(e.kind, Treasure, Egg, Shield, Lollipop, Inverter, FloorBomb, CeilingBomb, HomingBombAsleep, HomingBombAwake))
			e.clip_time = static_cast<std::int16_t>(random.below(23));
		if (e.kind == GlueBall) e.remove();
		if (net.active && one_of(e.kind, Crate, Goal, GoldenKey, HelicopterEnemy, TankEnemy)) e.remove();
	}
	entities.sort_for_play();
	find_crates(*this);
	crate_stack.clear();

	camera.target = b.position;
	camera.look = {};
	engines = {};
	net.outbox.clear();
	net.news.clear();
	net.told_sprite = kNoSprite;
	for (RemotePlayer& p : net.players) {
		p.sprite = kNoSprite;
		p.time = p.previous_time = 0;
		p.velocity = {};
	}
	notices.clear();
	notice_time = 0;
	flight.cargo = Cargo::None;
	flight.sprite = kNoSprite;
	air_gauge.visible = power_gauge.visible = false;
	progress.found_golden_key = false;
	progress.goal_pause = 0;
	progress.outcome = 0;
	time = 0;
	paused = false;
}

void World::prepare_build()
{
	for (Entity& e : entities) {
		e.rewind();
		if (e.kind == EntityKind::GlueBall) e.remove();
	}
	flight.cargo = Cargo::None;
	flight.sprite = kNoSprite;
	net.outbox.clear();
	time = 0;
	paused = false;
}

void World::change_stage(Stage s)
{
	stage = s;
	if (building()) silence_engines();
	else resume_engines();
}

void World::silence_engines()
{
	const auto stop = [&](bool on, Sound s) { if (on) sounds.push_back({ SoundEvent::Kind::Stop, s, {} }); };
	stop(engines.helicopter_high, Sound::HelicopterHigh);
	stop(engines.helicopter_low, Sound::HelicopterLow);
	stop(engines.jeep_high, Sound::JeepHigh);
	stop(engines.jeep_low, Sound::JeepLow);
}

void World::resume_engines()
{
	std::optional<Sound> running;
	if (engines.helicopter_high) running = Sound::HelicopterHigh;
	if (engines.helicopter_low) running = Sound::HelicopterLow;
	if (engines.jeep_high) running = Sound::JeepHigh;
	if (engines.jeep_low) running = Sound::JeepLow;
	if (running) sounds.push_back({ SoundEvent::Kind::Loop, *running, { kViewWidth / 2, kViewHeight / 2 } });
}

void World::set_keys(Keys k) { keys = player.inverted ? mirrored(k) : k; }

void World::step()
{
	step_entities(*this);
	if (building()) {
		scroll_editor();
		return;
	}
	step_player(*this);
	for (RemotePlayer& p : net.players) {
		if (p.visible() && p.lift >= 0 && p.lift < EntityStore::size()) p.position.y = entities[p.lift].position.y - (kPlayerSize - kFloorGap);
	}
	step_notices();
}

void World::scroll_editor()
{
	constexpr int kStep = 50;
	const Rect limits = mission.view_limits();
	const auto scroll = [&](Key back, Key forth, int& v, int limit) {
		if (keys.has(forth)) v = std::min(v + kStep, limit);
		if (keys.has(back)) v = std::max(v - kStep, 0);
	};
	scroll(Key::Left, Key::Right, camera.position.x, limits.right);
	scroll(Key::Up, Key::Down, camera.position.y, limits.bottom);
}

void World::begin_frame()
{
	camera.shaken = camera.position;
	if (camera.shake == Shake::None || (paused && data.rules.pause_stops_shaking)) return;
	const auto it = data.shakes.find(static_cast<int>(camera.shake));
	if (it == data.shakes.end()) return;
	const auto& offsets = it->second;
	if (camera.shake_time >= static_cast<int>(offsets.size())) {
		camera.shake = Shake::None;
		return;
	}
	constexpr int kStrength = 3;
	const Point o = offsets[static_cast<std::size_t>(camera.shake_time++)];
	const Rect limits = mission.view_limits();
	camera.shaken = { camera.position.x + kStrength * o.x, camera.position.y + kStrength * o.y };
	if (data.rules.shaking_stays_on_map) camera.shaken = { std::clamp(camera.shaken.x, 0, limits.right), std::clamp(camera.shaken.y, 0, limits.bottom) };
}

Point World::allowed_in_training(Point p) const
{
	if (!in_training()) return p;
	if (progress.treasures == 0) p.x = std::min(p.x, 212);
	if (progress.treasures == 1) p.x = std::min(p.x, 788);
	return p;
}

void World::finish_frame()
{
	// Dripping slime and lightning live only where they are seen.
	const Point first = cell_of(camera.shaken);
	for (int x = first.x; x < first.x + kViewWidth / kCell + 2; ++x) {
		for (int y = first.y; y < first.y + kViewHeight / kCell + 2; ++y) {
			const Point cell{ x, y };
			if (!on_map(cell)) continue;
			const int t = tiles.front(cell);
			if (tile::is_one_of(t, tile::kSlimeDrip, tile::kSlimeDripIdle)) {
				const bool falling = tile::within(data.tiles.slime_drip.frame(time, cell), 404, 407);
				tiles.set_front(cell, falling ? tile::kSlimeDrip : tile::kSlimeDripIdle);
			} else if (t == tile::kLightning) {
				thunder(*this, cell);
			}
		}
	}
	player.position = allowed_in_training(player.position);
	trail_sparks(*this);
	constexpr int kLastTime = 32767;
	time = time == kLastTime ? 0 : time + 1;
}

bool World::spawn(EntityKind kind, Point p, int speed, bool tell_others)
{
	const int slot = entities.allocate();
	if (slot == kNobody) return false;
	Entity& e = entities[slot];
	e.kind = kind;
	e.stay_at(p);
	animate(*this, slot);

	if (speed != 0) {
		const bool vertical = std::abs(speed) > 50;
		const int pace = vertical ? std::abs(speed) - 50 : std::abs(speed);
		const int sign = speed > 0 ? 1 : -1;
		const Point direction = vertical ? Point{ 0, sign } : Point{ sign, 0 };
		const int distance = free_flight(*this, p, direction, kind);
		if (distance != 0) {
			e.end = p + Point{ direction.x * distance, direction.y * distance };
			e.wait_at_start = 0;
			e.advance_ticks = static_cast<std::int16_t>(distance * pace / kCell);
			e.leg = Leg::Advance;
			e.leg_time = 0;
		} else if (kind == EntityKind::GlueBall) {
			e.remove();
			return true;
		}
	}
	put_ball_first(*this, slot);
	if (tell_others) net.outbox.push(entity_event(WorldEvent::Kind::EntityStarted, kind, p, speed));
	return true;
}

bool World::destroy(EntityKind kind, Point p, bool tell_others)
{
	const int slot = entities.find(kind, p);
	if (slot == kNobody) return false;
	entities[slot].remove();
	if (tell_others) net.outbox.push(entity_event(WorldEvent::Kind::EntityRemoved, kind, p, 0));
	return true;
}

void World::set_tile(Point p, int t, bool tell_others)
{
	tiles.set_front(cell_of(p), t);
	if (tell_others)
		net.outbox.push({ WorldEvent::Kind::TileChanged, 0, static_cast<std::int16_t>(p.x), static_cast<std::int16_t>(p.y), static_cast<std::int16_t>(t) });
}

void World::explode(EntityKind explosion, Point p, Shake s)
{
	spawn(explosion, p - Point{ 34, 34 });
	shake(s);
}

void World::play(Sound s, Point p, bool loop)
{
	if (!loop)
		net.outbox.push({ WorldEvent::Kind::SoundPlayed, 0, static_cast<std::int16_t>(p.x), static_cast<std::int16_t>(p.y), static_cast<std::int16_t>(s) });
	sounds.push_back({ loop ? SoundEvent::Kind::Loop : SoundEvent::Kind::Play, s, to_view(p) });
	if (s == Sound::HelicopterHigh) engines.helicopter_high = true;
	if (s == Sound::HelicopterLow) engines.helicopter_low = true;
	if (s == Sound::JeepHigh) engines.jeep_high = true;
	if (s == Sound::JeepLow) engines.jeep_low = true;
}

void World::stop(Sound s)
{
	sounds.push_back({ SoundEvent::Kind::Stop, s, {} });
	if (s == Sound::HelicopterHigh) engines.helicopter_high = false;
	if (s == Sound::HelicopterLow) engines.helicopter_low = false;
	if (s == Sound::JeepHigh) engines.jeep_high = false;
	if (s == Sound::JeepLow) engines.jeep_low = false;
}

void World::stop_engines()
{
	for (Sound s : { Sound::HelicopterHigh, Sound::HelicopterLow, Sound::JeepHigh, Sound::JeepLow }) stop(s);
}

void World::update_engine_sounds(Point p)
{
	const auto move = [&](bool on, Sound s) { if (on) sounds.push_back({ SoundEvent::Kind::Move, s, to_view(p) }); };
	move(engines.helicopter_high, Sound::HelicopterHigh);
	move(engines.helicopter_low, Sound::HelicopterLow);
	move(engines.jeep_high, Sound::JeepHigh);
	move(engines.jeep_low, Sound::JeepLow);
}

constexpr int kNoticeTicks = 200;
constexpr std::size_t kNoticeLines = 4;

void World::notify(const std::string& text)
{
	if (notices.size() == kNoticeLines) notices.erase(notices.begin());
	notices.push_back(text);
	notice_time = kNoticeTicks;
	play_at_view(Sound::Treasure, { kViewWidth / 2, kViewHeight / 2 });
}

void World::step_notices()
{
	if (notice_time > 0) {
		--notice_time;
		return;
	}
	if (!notices.empty()) notices.erase(notices.begin());
	notice_time = kNoticeTicks;
}

Atlas World::player_atlas() const
{
	if (!net.active || net.team <= 0) return Atlas::Blupi;
	return static_cast<Atlas>(static_cast<int>(Atlas::Blupi2) + net.team - 1);
}

Point World::view_around(Point p) const
{
	const Rect limits = mission.view_limits();
	return { std::clamp(p.x - kViewWidth / 2, 0, limits.right), std::clamp(p.y - kViewHeight / 2, 0, limits.bottom) };
}

} // namespace blupi
