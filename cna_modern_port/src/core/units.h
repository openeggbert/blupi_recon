// The fixed measures of the game world.
#pragma once

namespace blupi {

inline constexpr int kCell = 64;            // One map cell is 64 x 64 pixels.
inline constexpr int kMapSize = 100;        // A map is 100 x 100 cells.
inline constexpr int kMapPixels = kCell * kMapSize;
inline constexpr int kPlayerSize = 60;      // Blupi and most things that move are 60 x 60.
inline constexpr int kViewWidth = 640;      // The visible part of the world.
inline constexpr int kViewHeight = 480;
inline constexpr int kTicksPerSecond = 20;
inline constexpr int kTeams = 4;

inline constexpr int kFloorGap = 2;         // Blupi floats this far above the floor.
inline constexpr int kStandOffset = 4 + kFloorGap; // Standing Blupi's y inside a cell.
inline constexpr int kSurfaceDepth = 12;    // How deep a swimmer lies in the surface.
inline constexpr int kHangOffset = 12;      // Hanging Blupi's y inside a cell.
inline constexpr int kHoverHeight = 80;     // The hovercraft's air cushion.

// One step from `v` towards `target`, never past it.
constexpr int approach(int v, int target, int step)
{
	if (v < target) return v + step < target ? v + step : target;
	return v - step > target ? v - step : target;
}

} // namespace blupi
