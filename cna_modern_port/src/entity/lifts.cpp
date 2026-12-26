#include "entity/systems.h"

#include "sim/world.h"

#include <cstdlib>

namespace blupi {
namespace {

Rect surface(const Entity& lift) { return Rect::at(lift.position, kCell, 16); }

template <class Test>
int first_lift(const World& w, Test&& test)
{
	if (w.player.lift_pause != 0) return kNobody;
	for (int slot = 0; slot < EntityStore::size(); ++slot)
		if (const Entity& e = w.entities[slot]; is_lift(e.kind) && test(surface(e))) return slot;
	return kNobody;
}

} // namespace

int lift_crossed(const World& w, const Rect& feet, Point from, Point to)
{
	// A fast fall is tested in steps of half a body.
	constexpr int kStride = kPlayerSize / 2;
	const int dy = to.y - from.y;
	const int stride = dy < 0 ? -kStride : kStride;
	const int strides = std::abs(dy) / kStride;
	return first_lift(w, [&](const Rect& lift) {
		for (int i = -strides; i <= 0; ++i)
			if (lift.overlaps(feet.moved(0, i * stride))) return true;
		return false;
	});
}

int lift_below(const World& w, Point p, int height)
{
	const Rect r = Rect::inset(p, kPlayerSize, 12, kPlayerSize - 2, 12, 1 - height);
	return first_lift(w, [&](const Rect& lift) { return lift.overlaps(r); });
}

bool is_sliding(const World& w, int slot)
{
	return slot != kNobody && tile::within(w.entities[slot].sprite, tile::kFirstSlidingLift, tile::kLastSlidingLift);
}

Edges edges_on_lift(World& w, int slot)
{
	Player& b = w.player;
	const int x = w.entities[slot].position.x;
	Edges e{ b.position.x + 24 < x, b.position.x + kPlayerSize - 24 > x + kCell };
	// Rolling edges throw Blupi off instead of letting him sway.
	if (is_sliding(w, slot) && e.any()) {
		e = e.left ? Edges{ false, true } : Edges{ true, false };
		b.lift_pause = 10;
	}
	return e;
}

void restart_lifts(World& w)
{
	for (Entity& e : w.entities) e.rewind();
}

} // namespace blupi
