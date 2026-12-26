// A small set of enum values, e.g. the keys held down in one tick.
#pragma once

#include <initializer_list>
#include <type_traits>

namespace blupi {

template <class E>
class EnumSet {
	using Bits = unsigned;

public:
	constexpr EnumSet() = default;
	constexpr EnumSet(E e) : bits_(bit(e)) {}
	constexpr EnumSet(std::initializer_list<E> es) { for (E e : es) bits_ |= bit(e); }
	static constexpr EnumSet from_bits(Bits bits) { EnumSet s; s.bits_ = bits; return s; }

	constexpr bool has(E e) const { return (bits_ & bit(e)) != 0; }
	constexpr bool any(EnumSet o) const { return (bits_ & o.bits_) != 0; }
	constexpr bool empty() const { return bits_ == 0; }
	constexpr EnumSet without(EnumSet o) const { return from_bits(bits_ & ~o.bits_); }
	constexpr void add(E e) { bits_ |= bit(e); }
	constexpr void remove(E e) { bits_ &= ~bit(e); }
	constexpr Bits bits() const { return bits_; }
	friend constexpr bool operator==(EnumSet, EnumSet) = default;

private:
	static constexpr Bits bit(E e) { return 1u << static_cast<std::underlying_type_t<E>>(e); }
	Bits bits_ = 0;
};

} // namespace blupi
