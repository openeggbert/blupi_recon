#pragma once

namespace blupi {

enum class Facing { Left = 1, Right = 2 };

constexpr Facing opposite(Facing f) { return f == Facing::Left ? Facing::Right : Facing::Left; }

} // namespace blupi
