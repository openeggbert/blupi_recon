// Crates that can be pushed and pulled, alone or in piles.
#include "entity/systems.h"

#include "sim/collision.h"
#include "sim/world.h"

#include <algorithm>

namespace blupi {
namespace {

Rect touch_area(const Entity& crate) { return Rect::at(crate.position - Point{ 1, 1 }, kCell + 1, kCell + 1); }

// Collects into world.crate_stack the crate and all that touch it, directly or
// through others, at its height or above.
void find_stack(World& w, int first, bool only_right_above)
{
	auto& stack = w.crate_stack;
	stack.assign(1, first);
	const Point base = w.entities[first].position;
	const auto belongs = [&](const Entity& e) {
		if (e.position.y > base.y) return false;
		return !only_right_above || (e.position.x >= base.x - kCell / 2 && e.position.x <= base.x + kCell / 2);
	};
	for (bool grown = true; grown;) {
		grown = false;
		for (std::size_t i = 0; i < stack.size(); ++i) {
			const int one = stack[i];
			if (!belongs(w.entities[one])) continue;
			for (int other : w.crates) {
				if (other == one || !belongs(w.entities[other]) || !touch_area(w.entities[other]).overlaps(touch_area(w.entities[one]))) continue;
				if (std::ranges::contains(stack, other)) continue;
				stack.push_back(other);
				grown = true;
			}
		}
	}
}

// Is there room at the new place, and floor under both ends of the lowest ones?
bool can_move(World& w, const Entity& crate, int dx, int lowest_y)
{
	const Point p{ crate.position.x + dx, crate.position.y };
	if (blocked(w, Rect::at(p, kCell, kCell), false)) return false;
	if (crate.position.y != lowest_y) return true;
	const int floor = p.y + kCell;
	return blocked(w, { p.x, floor, p.x + 20, floor + 2 }) && blocked(w, { p.x + kCell - 20, floor, p.x + kCell, floor + 2 });
}

} // namespace

void find_crates(World& w)
{
	w.crates.clear();
	for (int slot = 0; slot < EntityStore::size(); ++slot)
		if (w.entities[slot].kind == EntityKind::Crate) w.crates.push_back(slot);
}

void break_crates(World& w, int slot)
{
	find_stack(w, slot, true);
	for (int s : w.crate_stack) w.entities[s].remove();
	find_crates(w);
}

int crate_in_front(const World& w)
{
	const Point p = w.player.position;
	const Point hand{ w.player.faces_left() ? p.x + 16 - kCell / 2 : p.x + kPlayerSize - 16 + kCell / 2, p.y };
	for (int slot : w.crates) {
		const Point c = w.entities[slot].position;
		if (hand.x > c.x && hand.x < c.x + kCell && hand.y > c.y && hand.y < c.y + kCell) return slot;
	}
	return kNobody;
}

bool push_crate(World& w, int slot, Point to, bool pulling)
{
	const Point from = w.entities[slot].position;
	const int dx = to.x - from.x;
	find_stack(w, slot, pulling);
	if (!std::ranges::all_of(w.crate_stack, [&](int s) { return can_move(w, w.entities[s], dx, from.y); })) return false;
	for (int s : w.crate_stack) {
		Entity& e = w.entities[s];
		e.position.x += dx;
		e.start.x += dx;
		e.end.x += dx;
	}
	return true;
}

int crate_speed(const World& w, int fastest)
{
	const Player& b = w.player;
	int speed = std::max(fastest - (static_cast<int>(w.crate_stack.size()) - 1) / 2, 1);
	if (b.has(Power::Lollipop)) speed *= 2;
	constexpr int kStartUp = 20;       // He needs a second to get it moving.
	if (b.action_time < kStartUp) speed = std::max(speed * b.action_time / kStartUp, 1);
	return speed;
}

} // namespace blupi
