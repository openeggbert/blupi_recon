// Little-endian records in memory, for the original file formats.
#pragma once

#include "core/geometry.h"

#include <cstdint>
#include <span>
#include <stdexcept>
#include <string>
#include <type_traits>
#include <vector>

namespace blupi {

using Bytes = std::vector<std::uint8_t>;

class BinaryReader {
public:
	explicit BinaryReader(std::span<const std::uint8_t> bytes) : bytes_(bytes) {}

	std::int16_t i16() { return static_cast<std::int16_t>(number(2)); }
	std::int32_t i32() { return static_cast<std::int32_t>(number(4)); }
	std::uint8_t u8() { return static_cast<std::uint8_t>(number(1)); }
	bool flag() { return i32() != 0; }
	template <class E> requires std::is_enum_v<E> E enum16() { return static_cast<E>(i16()); }
	template <class E> requires std::is_enum_v<E> E enum32() { return static_cast<E>(i32()); }
	Point point() { const int x = i32(); return { x, i32() }; }
	std::string text(std::size_t size)          // Up to the first zero.
	{
		std::string s;
		const auto part = take(size);
		for (std::uint8_t c : part) {
			if (c == 0) break;
			s.push_back(static_cast<char>(c));
		}
		return s;
	}
	void skip(std::size_t size) { take(size); }
	std::size_t position() const { return at_; }

private:
	std::span<const std::uint8_t> take(std::size_t size)
	{
		if (bytes_.size() - at_ < size) throw std::runtime_error("file too short");
		const auto part = bytes_.subspan(at_, size);
		at_ += size;
		return part;
	}
	std::uint32_t number(std::size_t size)
	{
		std::uint32_t v = 0;
		const auto part = take(size);
		for (std::size_t i = 0; i < size; ++i) v |= static_cast<std::uint32_t>(part[i]) << (8 * i);
		return v;
	}

	std::span<const std::uint8_t> bytes_;
	std::size_t at_ = 0;
};

class BinaryWriter {
public:
	void i16(int v) { number(static_cast<std::uint32_t>(v), 2); }
	void i32(int v) { number(static_cast<std::uint32_t>(v), 4); }
	void u8(int v) { number(static_cast<std::uint32_t>(v), 1); }
	void flag(bool v) { i32(v ? 1 : 0); }
	template <class E> requires std::is_enum_v<E> void enum16(E v) { i16(static_cast<int>(v)); }
	template <class E> requires std::is_enum_v<E> void enum32(E v) { i32(static_cast<int>(v)); }
	void point(Point p) { i32(p.x); i32(p.y); }
	void text(const std::string& s, std::size_t size)
	{
		for (std::size_t i = 0; i < size; ++i) u8(i + 1 < size && i < s.size() ? s[i] : 0);
	}
	void zeros(std::size_t size) { bytes_.resize(bytes_.size() + size); }
	Bytes take() { return std::move(bytes_); }

private:
	void number(std::uint32_t v, std::size_t size)
	{
		for (std::size_t i = 0; i < size; ++i) bytes_.push_back(static_cast<std::uint8_t>(v >> (8 * i) & 0xff));
	}
	Bytes bytes_;
};

} // namespace blupi
