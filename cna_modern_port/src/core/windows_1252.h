// The original game, its files and its letters use Windows-1252: one byte for
// one letter. Everything inside the game does too; UTF-8 stays outside.
#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <string_view>

namespace blupi {

inline constexpr std::array<char16_t, 32> kWindows1252{
	0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d, 0x017d, 0x8f,
	0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x9d, 0x017e, 0x0178,
};

inline char32_t from_windows_1252(char c)
{
	const auto b = static_cast<unsigned char>(c);
	return b >= 0x80 && b < 0xa0 ? kWindows1252[b - 0x80u] : b;
}

// 0 = there is no such letter.
inline char to_windows_1252(char32_t c)
{
	if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) return static_cast<char>(static_cast<unsigned char>(c));
	for (std::size_t i = 0; i < kWindows1252.size(); ++i)
		if (kWindows1252[i] == c) return static_cast<char>(static_cast<unsigned char>(0x80 + i));
	return 0;
}

inline std::string to_windows_1252(std::string_view utf8)
{
	std::string out;
	for (std::size_t i = 0; i < utf8.size();) {
		const auto lead = static_cast<unsigned char>(utf8[i++]);
		const int more = lead < 0xc0 ? 0 : lead < 0xe0 ? 1 : lead < 0xf0 ? 2 : 3;
		char32_t c = more == 0 ? lead : lead & (0x3fu >> more);
		for (int k = 0; k < more && i < utf8.size(); ++k) c = c << 6 | (static_cast<unsigned char>(utf8[i++]) & 0x3fu);
		const char letter = to_windows_1252(c);
		out.push_back(letter == 0 && c != 0 ? '?' : letter);
	}
	return out;
}

inline std::string to_utf8(std::string_view text)
{
	std::string out;
	const auto put = [&](char32_t v) { out.push_back(static_cast<char>(static_cast<unsigned char>(v))); };
	for (char letter : text) {
		const char32_t c = from_windows_1252(letter);
		if (c < 0x80) put(c);
		else if (c < 0x800) { put(0xc0 | c >> 6); put(0x80 | (c & 0x3f)); }
		else { put(0xe0 | c >> 12); put(0x80 | (c >> 6 & 0x3f)); put(0x80 | (c & 0x3f)); }
	}
	return out;
}

} // namespace blupi
