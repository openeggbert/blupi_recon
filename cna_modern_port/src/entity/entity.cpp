#include "entity/entity.h"

#include "world/tile_map.h"

#include <algorithm>

namespace blupi {

int EntityStore::allocate()
{
	for (int i = 0; i < size(); ++i) {
		if ((*this)[i].alive()) continue;
		(*this)[i] = {};
		return i;
	}
	return kNobody;
}

namespace {

bool is_at(const Entity& e, Point p)
{
	constexpr int kReach = 100;
	const auto close = [](int a, int b) { return a >= b - kReach && a <= b + kReach; };
	if (e.kind == EntityKind::GlueBall && e.start.x != e.end.x) return close(e.position.x, p.x) && e.position.y == p.y;
	if (e.kind == EntityKind::GlueBall && e.start.y != e.end.y) return close(e.position.y, p.y) && e.position.x == p.x;
	return e.position == p;
}

} // namespace

int EntityStore::find(EntityKind kind, Point p) const
{
	for (int i = 0; i < size(); ++i)
		if ((*this)[i].kind == kind && (*this)[i].alive() && is_at((*this)[i], p)) return i;
	return kNobody;
}

int EntityStore::find_any(Point p) const
{
	for (int i = 0; i < size(); ++i)
		if ((*this)[i].alive() && is_at((*this)[i], p)) return i;
	return kNobody;
}

void EntityStore::sort_for_play()
{
	// Close the gaps; the slots behind keep what was in them, only dead.
	auto last = begin();
	for (const Entity& e : slots_)
		if (e.alive()) *last++ = e;
	for (auto it = last; it != end(); ++it) it->remove();

	const auto rank = [](const Entity& e) {
		if (one_of(e.kind, EntityKind::FloorBomb, EntityKind::CeilingBomb, EntityKind::HomingBombAsleep, EntityKind::HomingBombAwake)) return 1;
		return e.kind == EntityKind::Crate ? 2 : 3;
	};
	std::stable_sort(begin(), last, [&](const Entity& a, const Entity& b) { return rank(a) < rank(b); });
}

EntityKind EntityStore::remove_in_cell(Point cell)
{
	EntityKind last = EntityKind::None;
	for (Entity& e : slots_) {
		if (!e.alive() || (cell_of(e.start) != cell && cell_of(e.end) != cell)) continue;
		last = e.kind;
		e.remove();
	}
	return last;
}

} // namespace blupi
