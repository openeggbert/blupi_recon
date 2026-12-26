// The two layers of a map: what Blupi can touch, and the scenery behind it.
#pragma once

#include "core/geometry.h"
#include "core/units.h"
#include "world/tile.h"

#include <array>
#include <bitset>
#include <cstdint>

namespace blupi {

constexpr bool on_map(Point cell) { return cell.x >= 0 && cell.x < kMapSize && cell.y >= 0 && cell.y < kMapSize; }
constexpr bool inside_world(Point p) { return p.x >= 0 && p.x < kMapPixels && p.y >= 0 && p.y < kMapPixels; }
constexpr Point cell_of(Point p) { return { p.x / kCell, p.y / kCell }; }
constexpr Point corner_of(Point cell) { return { cell.x * kCell, cell.y * kCell }; }

class TileMap {
public:
	static constexpr std::size_t kCells = static_cast<std::size_t>(kMapSize) * kMapSize;
	using Layer = std::array<std::int16_t, kCells>;       // Column by column, as in the mission files.

	TileMap() { clear(); }
	void clear() { front_.fill(tile::kNone); back_.fill(tile::kNone); }

	// A place below the last row reads the top of the next column, as it always
	// did: Blupi falling out of the world still asks what is around him.
	int front(Point cell) const { return read(front_, cell); }
	int back(Point cell) const { return read(back_, cell); }
	void set_front(Point cell, int t) { write(front_, cell, t); }
	void set_back(Point cell, int t) { write(back_, cell, t); }

	// The front tile at a pixel of the world.
	int front_at(Point p) const { return front(cell_of(p)); }

	Layer& front_layer() { return front_; }
	Layer& back_layer() { return back_; }
	const Layer& front_layer() const { return front_; }
	const Layer& back_layer() const { return back_; }

private:
	static int index(Point c) { return c.x * kMapSize + c.y; }
	static int read(const Layer& l, Point c)
	{
		const int i = index(c);
		return i >= 0 && i < static_cast<int>(kCells) ? l[static_cast<std::size_t>(i)] : tile::kNone;
	}
	static void write(Layer& l, Point c, int t)
	{
		const int i = index(c);
		if (i >= 0 && i < static_cast<int>(kCells)) l[static_cast<std::size_t>(i)] = static_cast<std::int16_t>(t);
	}

	Layer front_;
	Layer back_;
};

// Cells something has flown or driven through. Blupi is never put back there.
class CellMarks {
public:
	void clear() { bits_.reset(); }
	void mark(Point cell) { if (on_map(cell)) bits_.set(index(cell)); }
	bool marked(Point cell) const { return on_map(cell) && bits_.test(index(cell)); }

	// As in the saved games: 13 bytes per row, the lowest bit first.
	static constexpr int kBytesPerRow = (kMapSize - 1) / 8 + 1;

private:
	static std::size_t index(Point c) { return static_cast<std::size_t>(c.y) * kMapSize + static_cast<std::size_t>(c.x); }
	std::bitset<TileMap::kCells> bits_;
};

} // namespace blupi
