// Small helpers for reading the files of data/.
#pragma once

#include "data/embedded.h"
#include "data/game_data.h"

#include <nlohmann/json.hpp>

#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace blupi {

using Json = nlohmann::json;

inline Json load_file(const std::string& directory, const char* name)
{
	const std::string_view file = embedded_file(directory + "/" + name);
	if (file.empty()) throw std::runtime_error("no embedded file " + directory + "/" + name);
	return Json::parse(file);
}

// Where the data of a release of the first game are, what it changes last.
inline std::vector<std::string> first_game_directories(Release r)
{
	switch (r) {
	case Release::June1998: return { "sb1", "sb1/trial", "sb1/june_1998" };
	case Release::Demo: return { "sb1", "sb1/trial", "sb1/demo" };
	case Release::Valueware: return { "sb1", "sb1/trial" };
	default: return { "sb1" };
	}
}

inline Atlas atlas_named(const std::string& name)
{
	static const std::map<std::string, Atlas> names{
		{ "object", Atlas::Object }, { "element", Atlas::Element }, { "explosion", Atlas::Explosion }, { "blupi", Atlas::Blupi },
		{ "blupi_2", Atlas::Blupi2 }, { "blupi_3", Atlas::Blupi3 }, { "blupi_4", Atlas::Blupi4 },
	};
	return names.at(name);
}

inline Clip clip_of(const Json& j)
{
	if (j.is_array()) return { j.get<std::vector<int>>(), 1 };
	return { j.at("frames").get<std::vector<int>>(), j.value("ticks", 1) };
}

inline TileClip tile_clip_of(const Json& j)
{
	return { clip_of(j), j.value("spread", false) };
}

// "0-14 23 25-27"
template <class F> void for_ranges(const std::string& text, F&& f)
{
	std::istringstream in(text);
	for (std::string item; in >> item;) {
		const auto dash = item.find('-', 1);
		const int first = std::stoi(item.substr(0, dash));
		const int last = dash == std::string::npos ? first : std::stoi(item.substr(dash + 1));
		for (int i = first; i <= last; ++i) f(i);
	}
}

// [glyph, x, y] or [glyph, x, y, accent, x, y]
inline Font::Character character_of(const Json& c)
{
	Font::Character out;
	out.body = { c.at(0).get<int>(), { c.at(1).get<int>(), c.at(2).get<int>() } };
	if (c.size() > 3) out.accent = { c.at(3).get<int>(), { c.at(4).get<int>(), c.at(5).get<int>() } };
	return out;
}

} // namespace blupi
