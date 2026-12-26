// Travelling between two places, and being carried by lifts.
#include "entity/systems.h"

#include "sim/collision.h"
#include "sim/tile_rules.h"
#include "sim/world.h"

#include <cstdlib>

namespace blupi {
namespace {

void announce_lift(World& w, int slot, WorldEvent::Kind kind)
{
	if (!w.net.host) return;
	WorldEvent e{ .kind = kind };
	e.value = static_cast<std::int16_t>(slot);
	w.net.outbox.push(e);
}

// An awake homing bomb creeps towards Blupi and explodes at the first obstacle.
void home_in(World& w, int slot)
{
	Entity& bomb = w.entities[slot];
	const Point goal = w.player.position;
	const auto towards = [](int from, int to) { return from + (to > from) - (to < from); };
	Point next{ towards(bomb.position.x, goal.x), towards(bomb.position.y, goal.y) };
	if (sweep(w, Rect::inset(next, kPlayerSize, 10, 10, 10, 10), bomb.position, next)) {
		bomb.stay_at(next);
		return;
	}
	w.destroy(bomb.kind, bomb.position);
	next -= { kCell / 2 + 2, kCell / 2 + 2 };
	w.spawn(EntityKind::ExplosionVehicle, next);
	w.play(Sound::Explosion, next);
	w.shake(Shake::Blast);
}

Point between(Point from, Point to, int time, int duration)
{
	return { (to.x - from.x) * time / duration + from.x, (to.y - from.y) * time / duration + from.y };
}

void next_leg(Entity& e, Leg leg)
{
	e.leg = leg;
	e.leg_time = 0;
}

void wait_or_leave(Entity& e, int wait, Leg next)
{
	if (e.leg_time < wait) ++e.leg_time;
	else next_leg(e, next);
}

void travel(World& w, int slot)
{
	Entity& e = w.entities[slot];
	switch (e.leg) {
	case Leg::WaitAtStart:
		if (e.leg_time == 0) announce_lift(w, slot, WorldEvent::Kind::LiftLeavesStart);
		wait_or_leave(e, e.wait_at_start, Leg::Advance);
		break;
	case Leg::Advance:
		if (e.position != e.end) {
			++e.leg_time;
			if (e.advance_ticks != 0) e.position = between(e.start, e.end, e.leg_time, e.advance_ticks);
		} else if (one_of(e.kind, EntityKind::Bubbles, EntityKind::GlueBall)) {
			e.remove();
		} else {
			if (e.kind == EntityKind::GluedEnemy) e.stay_at(e.position);
			next_leg(e, Leg::WaitAtEnd);
		}
		break;
	case Leg::WaitAtEnd:
		if (e.leg_time == 0) announce_lift(w, slot, WorldEvent::Kind::LiftLeavesEnd);
		wait_or_leave(e, e.wait_at_end, Leg::Return);
		break;
	case Leg::Return:
		if (e.position != e.start) {
			++e.leg_time;
			if (e.return_ticks != 0) e.position = between(e.end, e.start, e.leg_time, e.return_ticks);
		} else {
			next_leg(e, Leg::WaitAtStart);
		}
		break;
	}
}

void move(World& w, int slot)
{
	Entity& e = w.entities[slot];
	Player& blupi = w.player;

	// Does Blupi stand on it before it moves?
	const Point before = e.position;
	const Rect soles = Rect::inset(blupi.position, kPlayerSize, 20, kPlayerSize - 2, 20, 1);
	const bool carries = is_lift(e.kind) && blupi.mode != Mode::Hanging && Rect::at(e.position, kCell, 16).overlaps(soles);

	if (e.kind == EntityKind::HomingBombAwake && blupi.in_control && !blupi.has(Power::Invisible)) home_in(w, slot);
	if (e.travels()) travel(w, slot);
	if (e.kind == EntityKind::OpeningDoor && e.leg == Leg::WaitAtEnd) e.remove();

	const Point covered{ e.position.x, is_lift(e.kind) ? e.position.y - kCell : e.position.y };
	if (w.data.rules.marks_paths) w.travel_path.mark({ (covered.x + kCell / 2) / kCell, (covered.y + kCell / 2) / kCell });

	if (!carries) return;
	blupi.lift_motion = { e.position.x - before.x, e.position.y - (blupi.position.y + kPlayerSize - kFloorGap) };
	if (e.kind == EntityKind::ConveyorRight) blupi.lift_motion.x += 2;
	if (e.kind == EntityKind::ConveyorLeft) blupi.lift_motion.x -= 2;
	if (blupi.lift_pause == 0) blupi.lift = slot;
}

// Where the wreck of a vehicle lies when the vehicle was at `p`.
Point wreck_place(Point p) { return p + Point{ 2, kStandOffset }; }

void meet_player_bombs_and_cloud(World& w, int slot)
{
	Entity& enemy = w.entities[slot];
	if (const int bomb = player_bomb_touching(w, enemy.position); bomb != kNobody) {
		w.spawn(EntityKind::Explosion, enemy.position - Point{ 34, 34 });
		w.play(Sound::Explosion, enemy.position);
		w.shake_a_little();
		const Point wreck = wreck_place(enemy.position);
		w.destroy(enemy.kind, enemy.position);
		w.spawn(EntityKind::VanishingEnemy, wreck);
		w.destroy(w.entities[bomb].kind, w.entities[bomb].position);
	}
	if (in_cloud_of_player(w, enemy.position)) {
		const Point wreck = wreck_place(enemy.position);
		w.destroy(enemy.kind, enemy.position);
		w.spawn(EntityKind::ElectrocutedEnemy, wreck, 55);
		w.play(Sound::Electrocute, wreck);
	}
}

void hit_with_glue(World& w, int slot)
{
	const Entity& ball = w.entities[slot];
	const int target = target_of_ball(w, ball.position);
	if (target == kNobody) return;
	splash_glue(w, ball.position);
	w.destroy(ball.kind, ball.position);
	const EntityKind kind = w.entities[target].kind;
	const Point place = w.entities[target].position;
	w.destroy(kind, place);
	if (one_of(kind, EntityKind::HelicopterEnemy, EntityKind::TankEnemy)) w.spawn(EntityKind::GluedEnemy, wreck_place(place), 55);
}

} // namespace

void step_entities(World& w)
{
	w.player.lift_motion = {};
	w.player.lift = kNobody;
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		const Entity& e = w.entities[slot];
		if (!e.alive()) continue;
		move(w, slot);
		animate(w, slot);
		if (one_of(e.kind, EntityKind::Bulldozer, EntityKind::TankEnemy, EntityKind::HelicopterEnemy)) meet_player_bombs_and_cloud(w, slot);
		if (e.kind == EntityKind::GlueBall) hit_with_glue(w, slot);
	}
}

int free_flight(World& w, Point p, Point direction, EntityKind kind)
{
	if (w.data.rules.light_things_drift_far && one_of(kind, EntityKind::Exhaust, EntityKind::TreasureTrail, EntityKind::InverterStart, EntityKind::InverterStop,
			EntityKind::InverterSpin, EntityKind::ExplosionSpark))
		return 500;
	int distance = 0;
	for (Point cell{ (p.x + kCell / 2) / kCell, (p.y + kCell / 2) / kCell }; on_map(cell) && !full_block(w, w.tiles.front(cell)); cell += direction) {
		if (kind == EntityKind::GlueBall && w.data.rules.marks_paths) w.ball_path.mark(cell);
		distance += kCell;
	}
	if (one_of(kind, EntityKind::GluedEnemy, EntityKind::ElectrocutedEnemy) && distance >= kCell) distance -= kCell;
	if (kind == EntityKind::GlueBall && distance >= 10) distance -= 10;
	return distance;
}

} // namespace blupi
