// The world from the back to the front.
#include "render/scene.h"

#include "sim/tile_rules.h"

#include <cmath>

namespace blupi {
namespace {

using namespace tile;

constexpr int kOverlaySecret = 214;             // Marks what cannot be recognised.
constexpr int kStartMark = 30, kEndMark = 31;
constexpr int kTeamBadge = 120;
constexpr int kFirstDisguisedBlupi = 276, kLastDisguisedBlupi = 284;

bool is_explosion(EntityKind k)
{
	using enum EntityKind;
	return one_of(k, Explosion, ExplosionVehicle, ExplosionAnimal, ExplosionFan, ExplosionTransform, ExplosionBalloon, ExplosionTeleport, ExplosionSpark, Explosion9, Explosion10,
		GlueSplash1, GlueSplash2, GlueSplash3, Tentacle);
}

bool walks_on_ground(EntityKind k)
{
	using enum EntityKind;
	return one_of(k, Bulldozer, HelicopterEnemy, TankEnemy);
}

bool has_way(EntityKind k)
{
	using enum EntityKind;
	return is_lift(k) || one_of(k, MovingBomb, Bulldozer, Fish, Bird, Wasp, SlimeCreature, HelicopterEnemy, TankEnemy);
}

Atlas atlas_of_team(int team) { return team > 0 ? static_cast<Atlas>(static_cast<int>(Atlas::Blupi2) + team - 1) : Atlas::Blupi; }

class WorldScene {
public:
	WorldScene(DrawList& out, const World& w, const Placement& place, const SceneOptions& options) : out_(out), w_(w), place_(place), options_(options) {}

	void draw()
	{
		background();
		far_tiles();
		switches();
		if (w_.building()) starting_places();
		else if (w_.net.active) other_players();
		if (!w_.building() && !w_.player.in_front) player();
		things();
		near_tiles();
		lifts_and_ways();
		moving_tiles();
		explosions();
		if (!w_.building() && w_.player.in_front) sprite(player_atlas(), w_.player.sprite, on_screen(place_.player));
		if (w_.building() && options_.mark) editor_mark(*options_.mark);
	}

private:
	void editor_mark(const EditorMark& m)
	{
		constexpr int kFrame = 0, kFrameOfWayEnd = 31;
		for (int x = 0; x < m.size; ++x)
			for (int y = 0; y < m.size; ++y) sprite(Atlas::Object, m.waits_for_end ? kFrameOfWayEnd : kFrame, on_screen(corner_of(m.cell + Point{ x, y })));
	}
	void sprite(Atlas atlas, int index, Spot p) { out_.push_back(SpriteDraw{ atlas, index, p }); }
	Spot on_screen(Spot world) const { return world - place_.camera; }
	bool secrets_shown() const { return w_.cheats.show_secrets || w_.stage != Stage::Play; }
	bool near_view(Spot world) const
	{
		const Spot p = on_screen(world);
		return p.x >= -kCell && p.y >= -kCell && p.x <= static_cast<float>(place_.width) && p.y <= static_cast<float>(place_.height);
	}

	// Every cell that can be seen and one more around: some pictures are larger
	// than their cell or stand above it.
	template <class F> void for_cells(F&& f) const
	{
		const auto first = [&](float v) { return static_cast<int>(std::floor(v / kCell)) - 1; };
		const auto last = [&](float v, int size) { return static_cast<int>(std::floor((v + static_cast<float>(size)) / kCell)) + 1; };
		for (int x = first(place_.camera.x); x <= last(place_.camera.x, place_.width); ++x)
			for (int y = first(place_.camera.y); y <= last(place_.camera.y, place_.height); ++y)
				if (on_map({ x, y })) f(Point{ x, y }, on_screen(corner_of({ x, y })));
	}

	// It moves slower than the world and repeats itself.
	void background()
	{
		const auto offset = [](float camera, int size) { return static_cast<float>(static_cast<int>(camera) * 2 / 3 % size) + (camera - std::floor(camera)) * 2 / 3; };
		const float left = offset(place_.camera.x, kViewWidth), top = offset(place_.camera.y, kViewHeight);
		for (float x = -left; x < static_cast<float>(place_.width); x += kViewWidth)
			for (float y = -top; y < static_cast<float>(place_.height); y += kViewHeight) out_.push_back(PictureDraw{ Atlas::Background, { 0, 0, kViewWidth, kViewHeight }, { x, y } });
	}

	void far_tiles()
	{
		for_cells([&](Point cell, Spot p) {
			int t = w_.tiles.back(cell);
			if (t == kNone) return;
			constexpr int kSea = 203;
			Atlas atlas = Atlas::Explosion;     // Large pictures share a sheet with the explosions.
			if (t == kSea) {
				t = w_.data.tiles.sea_background.frame(w_.time, {});
				atlas = Atlas::Object;
			}
			p.y += 2;
			if (within(t, 66, 68) && atlas == Atlas::Explosion) p.y -= 13;
			if (within(t, 87, 89) && atlas == Atlas::Explosion) p.y -= 2;
			sprite(atlas, t, p);
		});
	}

	void switches()
	{
		for_cells([&](Point cell, Spot p) {
			if (const int t = w_.tiles.front(cell); is_one_of(t, kSwitchOff, kSwitchOn)) sprite(Atlas::Object, t, p);
		});
	}

	void starting_places()
	{
		for (int team = kTeams - 1; team >= 0; --team) {
			const StartPlace& start = w_.mission.starts[static_cast<std::size_t>(team)];
			const Spot p = on_screen(start.position);
			sprite(atlas_of_team(team), start.facing == Facing::Right ? 0 : 4, p);
			if (options_.separate_starts || w_.data.rules.starts_always_apart) sprite(Atlas::Button, kTeamBadge + team, p + Point{ team * 8 - 2, -20 });
		}
	}

	void cloud(Spot p, int shift)
	{
		constexpr int kFirstSpark = 48, kSparks = 6;
		for (int i = 0; i < 3; ++i) sprite(Atlas::Explosion, (shift + i + w_.time) % kSparks + kFirstSpark, p - Point{ 34, 34 });
	}
	void shield(Spot p)
	{
		if (!w_.data.rules.second_game) return sprite(Atlas::Element, w_.data.shield_front.frame(w_.time), p + Point{ 0, 2 });     // One ring, a little lower.
		sprite(Atlas::Element, w_.data.shield_front.frame(w_.time), p - Point{ 0, 2 });
		sprite(Atlas::Element, w_.data.shield_loop.frame(w_.time), p);
	}

	void other_players()
	{
		for (int i = 0; i < kTeams; ++i) {
			const RemotePlayer& other = w_.net.players[static_cast<std::size_t>(i)];
			if (!other.visible() || within(other.sprite, kFirstDisguisedBlupi, kLastDisguisedBlupi) || other.power == Power::Invisible) continue;
			const Spot p = on_screen(place_.others[static_cast<std::size_t>(i)]);
			if (other.power == Power::Shield) shield(p);
			if (other.power == Power::Lollipop) sprite(Atlas::Element, w_.data.magic_loop.frame(w_.time), p);
			if (other.power == Power::Cloud) cloud(p, i);
			sprite(other.atlas == Atlas::Blupi ? atlas_of_team(other.team) : other.atlas, other.sprite, p);
			sprite(Atlas::Button, kTeamBadge + other.team, p + Point{ 10, -20 });
		}
	}

	Atlas player_atlas() const { return w_.player.atlas == Atlas::Blupi ? w_.player_atlas() : w_.player.atlas; }

	void player()
	{
		const Player& b = w_.player;
		const Spot p = on_screen(place_.player);
		// The power flickers before it ends.
		const bool shown = b.power_time > 25 || w_.time % 4 < 2;
		if (shown) {
			switch (b.power) {
			case Power::Shield: shield(p); break;
			case Power::Lollipop: sprite(Atlas::Element, w_.data.magic_loop.frame(w_.time), p); break;
			case Power::Cloud: cloud(p, 0); break;
			case Power::Invisible: out_.push_back(GhostlyDraw{ player_atlas(), b.sprite, p }); return;
			case Power::None: break;
			}
		}
		sprite(player_atlas(), b.sprite, p);
	}

	void things()
	{
		for (int slot = EntityStore::size() - 1; slot >= 0; --slot) {
			const Entity& e = w_.entities[slot];
			const Spot world = place_.entities[static_cast<std::size_t>(slot)];
			if (!e.alive() || is_explosion(e.kind) || is_lift(e.kind) || !near_view(world)) continue;
			Spot p = on_screen(world);
			if (walks_on_ground(e.kind)) p = p + Point{ 2, kStandOffset };
			if (e.kind == EntityKind::SlimeCreature) p.y += kStandOffset;
			sprite(e.atlas, e.sprite, p);
			const bool disguised = e.kind == EntityKind::Crate && !within(e.sprite, 32, 34);
			if (disguised && secrets_shown()) sprite(Atlas::Object, kOverlaySecret, p);
		}
	}

	void near_tiles()
	{
		for_cells([&](Point cell, Spot p) {
			int t = w_.tiles.front(cell);
			if (t == kNone || moves(t) || is_one_of(t, kSwitchOff, kSwitchOn) || within(t, kWindLeft, kLastFan) || (t == kInvisible && !secrets_shown())) return;
			if (within(t, 107, 109) || t == 157) p.y -= 7;      // Grass grows above the edge.
			if (t == kBridge) p.y -= 2;
			if (t == kSpring) t = w_.data.tiles.spring.clip.frame(w_.time + cell.x * 7 * w_.data.tiles.spring.clip.ticks);
			sprite(Atlas::Object, t, p);
		});
	}

	void lifts_and_ways()
	{
		for (int slot = 0; slot < EntityStore::size(); ++slot) {
			const Entity& e = w_.entities[slot];
			const Spot world = place_.entities[static_cast<std::size_t>(slot)];
			if (is_lift(e.kind) && near_view(world)) sprite(e.atlas, e.sprite, on_screen(world));
			if (!w_.building() || !has_way(e.kind)) continue;
			if (near_view(e.end)) sprite(Atlas::Object, kEndMark, on_screen(e.end));
			if (near_view(e.start)) sprite(Atlas::Object, kStartMark, on_screen(e.start));
		}
	}

	const TileClip* clip_of(int t) const
	{
		const TileClips& c = w_.data.tiles;
		switch (t) {
		case kLava: return &c.lava;
		case kSlimeTrap: return w_.player.in_control ? &c.slime_trap : &c.slime_trap_excited;
		case kSlimeDrip:
		case kSlimeDripIdle: return &c.slime_drip;
		case kCrusher: return &c.crusher;
		case kSaw: return &c.saw;
		case kVanishingBlock: return &c.vanishing_block;
		case kWaterSurface: return &c.water_surface;
		case kWater: return &c.water;
		case kLightning: return &c.lightning;
		case kWindLeft: return &c.wind_left;
		case kWindRight: return &c.wind_right;
		case kWindUp: return &c.wind_up;
		case kWindDown: return &c.wind_down;
		case kFanLeft: return &c.fan_left;
		case kFanRight: return &c.fan_right;
		case kFanUp: return &c.fan_up;
		case kFanDown: return &c.fan_down;
		default: return nullptr;
		}
	}
	bool moves(int t) const { return clip_of(t) != nullptr; }

	void moving_tiles()
	{
		for_cells([&](Point cell, Spot p) {
			const int t = w_.tiles.front(cell);
			const TileClip* clip = clip_of(t);
			if (!clip || (t == kLightning && !lightning_strikes(w_, cell))) return;
			if (is_one_of(t, kSlimeDrip, kSlimeDripIdle)) p.y -= 9;
			sprite(Atlas::Object, clip->frame(w_.time, cell), p);
		});
	}

	void explosions()
	{
		for (int slot = 0; slot < EntityStore::size(); ++slot) {
			const Entity& e = w_.entities[slot];
			const Spot world = place_.entities[static_cast<std::size_t>(slot)];
			if (is_explosion(e.kind) && near_view(world)) sprite(e.atlas, e.sprite, on_screen(world));
		}
	}

	DrawList& out_;
	const World& w_;
	const Placement& place_;
	const SceneOptions& options_;
};

} // namespace

Placement Placement::of(const World& w)
{
	Placement p;
	p.camera = w.camera.shaken;
	p.player = w.player.position;
	p.flight = w.flight.active() ? w.flight.position() : Point{};
	for (std::size_t i = 0; i < p.others.size(); ++i) p.others[i] = w.net.players[i].position;
	for (int slot = 0; slot < EntityStore::size(); ++slot) p.entities[static_cast<std::size_t>(slot)] = w.entities[slot].position;
	return p;
}

Placement Placement::between(const Placement& before, const Placement& now, float part)
{
	constexpr float kFarthestStep = 64;     // Farther than this in one tick it was not a step but a jump.
	const auto way = [&](Spot from, Spot to) {
		const float dx = to.x - from.x, dy = to.y - from.y;
		if (std::abs(dx) > kFarthestStep || std::abs(dy) > kFarthestStep) return to;
		return Spot{ from.x + dx * part, from.y + dy * part };
	};
	Placement p = now;
	// The view moves by whole pixels, or the scenery would tremble against what stands in it.
	const Spot camera = way(before.camera, now.camera);
	p.camera = { std::floor(camera.x), std::floor(camera.y) };
	p.player = way(before.player, now.player);
	p.flight = way(before.flight, now.flight);
	for (std::size_t i = 0; i < p.others.size(); ++i) p.others[i] = way(before.others[i], now.others[i]);
	for (std::size_t i = 0; i < p.entities.size(); ++i) p.entities[i] = way(before.entities[i], now.entities[i]);
	return p;
}

void draw_world(DrawList& out, const World& w, const Placement& place, const SceneOptions& options)
{
	WorldScene(out, w, place, options).draw();
}

} // namespace blupi
