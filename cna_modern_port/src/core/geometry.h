// Integer geometry. The whole simulation counts in whole pixels.
#pragma once

#include <algorithm>

namespace blupi {

struct Point {
	int x = 0;
	int y = 0;

	friend constexpr bool operator==(const Point&, const Point&) = default;
	friend constexpr Point operator+(Point a, Point b) { return { a.x + b.x, a.y + b.y }; }
	friend constexpr Point operator-(Point a, Point b) { return { a.x - b.x, a.y - b.y }; }
	constexpr Point& operator+=(Point b) { x += b.x; y += b.y; return *this; }
	constexpr Point& operator-=(Point b) { x -= b.x; y -= b.y; return *this; }
};

// Left and top belong to the rectangle, right and bottom do not.
struct Rect {
	int left = 0;
	int top = 0;
	int right = 0;
	int bottom = 0;

	friend constexpr bool operator==(const Rect&, const Rect&) = default;

	static constexpr Rect at(Point p, int width, int height) { return { p.x, p.y, p.x + width, p.y + height }; }
	// Rectangle given by its distances from the four sides of a box at `p`.
	static constexpr Rect inset(Point p, int size, int left, int top, int right, int bottom)
	{
		return { p.x + left, p.y + top, p.x + size - right, p.y + size - bottom };
	}
	constexpr Rect moved(int dx, int dy) const { return { left + dx, top + dy, right + dx, bottom + dy }; }
	constexpr int width() const { return right - left; }
	constexpr int height() const { return bottom - top; }
	constexpr bool overlaps(const Rect& o) const
	{
		return std::max(left, o.left) < std::min(right, o.right) && std::max(top, o.top) < std::min(bottom, o.bottom);
	}
	constexpr bool contains(Point p) const { return p.x >= left && p.x < right && p.y >= top && p.y < bottom; }
};

} // namespace blupi
