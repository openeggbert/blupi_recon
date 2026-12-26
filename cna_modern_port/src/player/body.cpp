#include "player/body.h"

#include "sim/collision.h"
#include "sim/world.h"

namespace blupi {

Rect body(const World& w, Point p)
{
	const Player& b = w.player;
	const auto inset = [&](int side, int top, int bottom) { return Rect::inset(p, kPlayerSize, side, top, side, bottom); };
	const bool second = w.data.rules.second_game;
	switch (b.mode) {
	case Mode::Swimming:
	case Mode::Surfacing: return inset(12, second && b.action == Action::Stand ? 5 : 15, 10);
	case Mode::Jeep:
	case Mode::Tank: return second ? inset(2, 10, 2) : inset(12, 11, 2);        // In the first game vehicles were as narrow as Blupi.
	case Mode::Hovercraft: return inset(2, 2, 2);
	case Mode::Balloon: return inset(10, 5, 2);
	case Mode::Crushed: return inset(5, 39, 2);
	default: return inset(12, 11, 2);
	}
}

Rect feet(const World& w, Point p, int from, int to)
{
	const Rect r = body(w, p);
	return { r.left, p.y + kPlayerSize + from, r.right, p.y + kPlayerSize + to };
}

Rect touch_box(const World& w, Point p)
{
	if (!w.data.rules.second_game) return Rect::inset(p, kPlayerSize, 16, 11, 16, 2);
	const Rect r = body(w, p);
	return { p.x + 16, r.top, p.x + kPlayerSize - 16, r.bottom };
}

bool stands_on_ground(World& w)
{
	return !w.player.on_lift() && blocked(w, feet(w, w.player.position, -2, -1));
}

bool wall_beside(World& w, Point p, Facing side)
{
	Rect r = body(w, p);
	r.top = r.bottom - 20;
	r.bottom -= 2;
	if (side == Facing::Right) r.left = r.right - 2;
	else r.right = r.left + 2;
	return blocked(w, r);
}

void leave_walls(World& w)
{
	Point& p = w.player.position;
	Rect r = body(w, p);
	if (!blocked(w, r)) return;

	constexpr int kStep = 2, kTries = 50;
	const auto shift = [&](int dx, int dy) { r = r.moved(dx, dy); p += { dx, dy }; };
	// Moves by `d` until the strip given by `edge` is free.
	const auto until_free = [&](Point d, auto edge) {
		for (int i = 0; i < kTries; ++i) {
			if (!blocked(w, edge())) return true;
			shift(d.x, d.y);
		}
		return false;
	};
	const auto middle = [&](int left, int right) { return Rect{ left, p.y + 11, right, p.y + kPlayerSize - 2 }; };

	until_free({ 0, kStep }, [&] { return Rect{ p.x + 12, r.top, p.x + kPlayerSize - 12, r.top + 2 }; });
	until_free({ kStep, 0 }, [&] { return middle(r.left, r.left + 2); });
	until_free({ -kStep, 0 }, [&] { return middle(r.right - 2, r.right); });
	until_free({ kStep, 0 }, [&] { return Rect{ r.left, r.top, r.left + 2, r.bottom }; });
	until_free({ -kStep, 0 }, [&] { return Rect{ r.right - 2, r.top, r.right, r.bottom }; });
}

} // namespace blupi
