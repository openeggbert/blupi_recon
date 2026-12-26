#pragma once

#include <concepts>

namespace blupi {

// one_of(x, A, B, C): is x any of these?
template <class T, std::same_as<T>... Ts>
constexpr bool one_of(T value, Ts... options) { return ((value == options) || ...); }

} // namespace blupi
