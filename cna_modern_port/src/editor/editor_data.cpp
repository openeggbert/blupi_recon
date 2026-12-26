#include "editor/editor_data.h"

#include "data/json_reading.h"

namespace blupi {
namespace {

EntityKind kind_named(const std::string& name)
{
	const GameData& data = GameData::sb2();
	for (int k = 0; k < GameData::kKinds; ++k)
		if (data.look(k).name == name) return static_cast<EntityKind>(k);
	throw std::runtime_error("editor.json: nothing is called " + name);
}

std::set<int> set_of(const std::string& ranges)
{
	std::set<int> s;
	for_ranges(ranges, [&](int i) { s.insert(i); });
	return s;
}

Point point_of(const Json& j) { return { j[0].get<int>(), j[1].get<int>() }; }

TileTool tile_tool(const Json& j)
{
	TileTool t;
	t.variants = j.at("variants").get<std::vector<int>>();
	if (j.value("random", false)) t.pick = TileTool::Pick::RandomWithControl;
	if (j.value("always_random", false)) t.pick = TileTool::Pick::AlwaysRandom;
	if (j.contains("same_as_first")) t.same_as_first = j["same_as_first"].get<std::set<int>>();
	t.on_background = j.value("layer", "front") == "back";
	t.joins = j.value("borders", true);
	return t;
}

ObjectTool object_tool(const Json& j)
{
	static const std::map<std::string, ObjectTool::Next> kNext{
		{ "first", ObjectTool::Next::Always1st }, { "after_the_kind_in_the_cell", ObjectTool::Next::AfterKindInCell },
		{ "after_the_one_there", ObjectTool::Next::AfterThingThere }, { "after_the_look_there", ObjectTool::Next::AfterLookThere },
	};
	ObjectTool t;
	for (const Json& v : j.at("variants")) t.variants.push_back({ kind_named(v.at("kind")), atlas_named(v.at("atlas")), v.at("sprite") });
	t.offset = point_of(j.at("offset"));
	t.next = kNext.at(j.value("next", "first"));
	t.counter = j.value("counter", "");
	t.joins = j.value("borders", true);
	t.dragged = j.value("dragged", true);
	if (j.contains("replaces"))
		for (const Json& k : j["replaces"]) t.replaces.push_back(kind_named(k));
	return t;
}

PathTool path_tool(const Json& j)
{
	PathTool t;
	t.kind = kind_named(j.at("kind"));
	t.advance_per_cell = j.at("ticks_per_cell")[0];
	t.return_per_cell = j.at("ticks_per_cell")[1];
	t.wait = j.at("wait");
	if (j.contains("atlas")) t.atlas = atlas_named(j["atlas"]);
	t.sprite = j.value("sprite", kNoSprite);
	if (j.contains("after_click_on_itself")) t.after_click_on_itself = kind_named(j["after_click_on_itself"]);
	return t;
}

Tool tool_of(const Json& j)
{
	Tool t{ j.at("name"), j.at("button"), j.at("tip"), j.value("brush", 1), EraserTool{} };
	const std::string type = j.at("type");
	if (type == "tiles") t.kind = tile_tool(j);
	else if (type == "object") t.kind = object_tool(j);
	else if (type == "path") t.kind = path_tool(j);
	else if (type == "start") t.kind = StartTool{ j.at("team").get<int>() };
	else if (type != "eraser") throw std::runtime_error("editor.json: unknown tool type " + type);
	return t;
}

Borders borders_of(const Json& j)
{
	Borders b;
	b.families = j.at("families").get<std::vector<Borders::Family>>();
	for (const Json& c : j.at("coverings")) b.coverings.push_back({ set_of(c.at("around")), set_of(c.at("tiles")), c.at("family").get<Borders::Family>() });
	for (const Json& l : j.at("looks")) {
		const int tile = l.at("tile");
		b.looks[tile] = l.at("looks").get<std::vector<int>>();
		for (int look : b.looks[tile]) b.plain[look] = tile;
	}
	for (const Json& s : j.at("joined_only_to_each_other")) b.only_each_other.push_back(set_of(s));
	b.looks_stand_for_themselves = j.value("looks_stand_for_themselves", false);
	for (const auto& [sides, tiles] : j.at("closed_sides").items()) {
		const auto closed = [&](const char* side) { return sides.find(side) != std::string::npos; };
		const std::array<bool, 4> all{ closed("top"), closed("bottom"), closed("left"), closed("right") };
		for_ranges(tiles.get<std::string>(), [&](int t) { b.closed[t] = all; });
	}
	return b;
}

} // namespace

EditorData::EditorData(const std::string& directory)
{
	const Json j = load_file(directory, "editor.json");
	for (const Json& g : j.at("groups")) {
		ToolGroup group{ g.at("name"), {}, g.value("lift_looks", kNobody) };
		for (const Json& t : g.at("tools")) group.tools.push_back(tool_of(t));
		groups.push_back(std::move(group));
	}
	for (const auto& [numbers, looks] : j.at("lift_looks").items()) {
		if (numbers == "other") other_lift_looks = looks.get<std::vector<int>>();
		else for_ranges(numbers, [&](int n) { lift_looks[n] = looks.get<std::vector<int>>(); });
	}
	borders = borders_of(j.at("borders"));
}

const EditorData& EditorData::sb2()
{
	static const EditorData data("sb2");
	return data;
}

const EditorData& EditorData::sb1()
{
	static const EditorData data("sb1");
	return data;
}

} // namespace blupi
