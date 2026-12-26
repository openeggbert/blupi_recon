// What an entity looks like at each moment, and what it does at certain
// moments of its animation.
#include "entity/systems.h"

#include "sim/world.h"

namespace blupi {
namespace {

const Clip& patrol_clip(const PatrolClips& clips, const Entity& e)
{
	const bool leaves_to_the_left = e.start.x > e.end.x;
	switch (e.leg) {
	case Leg::WaitAtStart: return leaves_to_the_left ? clips.turn_left : clips.turn_right;
	case Leg::WaitAtEnd: return leaves_to_the_left ? clips.turn_right : clips.turn_left;
	case Leg::Advance: return leaves_to_the_left ? clips.left : clips.right;
	case Leg::Return: break;
	}
	return leaves_to_the_left ? clips.right : clips.left;
}

void shoot(World& w, Point p, int speed)
{
	if (w.spawn(EntityKind::GlueBall, p, speed)) w.play(Sound::Fire, p);
}

// Enemies in vehicles shoot while they turn round.
void shoot_glue(World& w, int slot)
{
	const Entity e = w.entities[slot];
	if (w.building() || !one_of(e.leg, Leg::WaitAtStart, Leg::WaitAtEnd)) return;
	if (e.kind == EntityKind::HelicopterEnemy && e.leg_time == 21) {
		shoot(w, e.position + Point{ 0, 40 }, 55);
	} else if (e.kind == EntityKind::TankEnemy && (e.leg_time == 3 || e.leg_time == 21)) {
		const bool came_from_left = (e.start.x < e.end.x && e.leg == Leg::WaitAtStart) || (e.start.x > e.end.x && e.leg == Leg::WaitAtEnd);
		const bool shoots_left = came_from_left == (e.leg_time == 3);
		shoot(w, e.position + Point{ shoots_left ? -30 : 30, kStandOffset }, shoots_left ? -5 : 5);
	}
}

// A lit stick of dynamite burns for three seconds, then explodes nine times
// around its place.
void burn_dynamite(World& w, int slot)
{
	struct Blast { int time, dx, dy; };
	static constexpr Blast kBlasts[] = {
		{ 60, 0, 0 }, { 63, -100, 8 }, { 65, 80, 10 }, { 66, -15, -100 }, { 69, 20, 70 }, { 72, 30, -50 }, { 74, -40, 30 }, { 77, -180, 10 }, { 79, 200, -10 },
	};
	for (const Blast& b : kBlasts)
		if (w.entities[slot].clip_time == b.time) blast(w, slot, b.dx, b.dy);
	if (w.entities[slot].clip_time >= 80) w.entities[slot].remove();
}

void collapse_bridge(World& w, int slot)
{
	Entity& e = w.entities[slot];
	if (e.clip_time == 0) w.play(Sound::BridgeCrack, e.start);
	if (e.clip_time == 137) w.play(Sound::BridgeFall, e.start);
}

} // namespace

void animate(World& w, int slot)
{
	Entity& e = w.entities[slot];
	const EntityLook& look = w.data.look(static_cast<int>(e.kind));
	const EntityKind kind = e.kind;

	if (kind == EntityKind::CollapsingBridge) collapse_bridge(w, slot);

	if (look.lifetime != 0 && e.clip_time >= look.lifetime) {
		e.remove();
		// The picture left in the empty slot is still seen by the crate list
		// until the next search for crates; trails leave their first one.
		if (one_of(kind, EntityKind::MagicTrail, EntityKind::ShieldTrail, EntityKind::TreasureTrail)) e.sprite = static_cast<std::int16_t>(look.clip.frame(0));
	} else if (look.patrol) {
		if (e.leg >= Leg::WaitAtStart && e.leg <= Leg::Return) e.sprite = static_cast<std::int16_t>(patrol_clip(*look.patrol, e).frame(e.leg_time));
	} else if (!look.clip.frames.empty()) {
		e.sprite = static_cast<std::int16_t>(look.clip.frame(e.clip_time));
	}
	if (look.atlas != Atlas::None) e.atlas = e.clip_time < look.intro_until ? look.intro_atlas : look.atlas;

	// The bridge's tile falls together with it; its last picture stays.
	if (kind == EntityKind::CollapsingBridge && e.alive()) w.tiles.set_front(cell_of(e.start), e.sprite);
	if (kind == EntityKind::LitDynamite) burn_dynamite(w, slot);
	shoot_glue(w, slot);

	// Shooting may have moved the ball into this slot; the time then passes for it.
	constexpr int kWrap = 32700;
	if (++e.clip_time > kWrap) e.clip_time = 0;
}

} // namespace blupi
