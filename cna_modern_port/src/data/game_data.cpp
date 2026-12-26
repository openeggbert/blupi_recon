#include "data/game_data.h"

#include "data/json_reading.h"

#include <stdexcept>

namespace blupi {
namespace {

std::vector<Sprite> sprites_of(const Json& j)
{
	std::vector<Sprite> out;
	const auto count = j.at("count").get<std::size_t>();
	for (const Json& s : j.at("sprites")) {
		if (out.size() == count) break;
		const int x = s[0], y = s[1], w = s[4], h = s[5];
		out.push_back({ { x, y, x + w, y + h }, { s[2].get<int>(), s[3].get<int>() } });
	}
	return out;
}

Font font_of(const Json& j)
{
	Font f;
	f.line_height = j.at("line_height");
	f.little_line_height = j.at("little_line_height");
	f.widths = j.at("widths").get<std::array<int, 128>>();
	f.little_widths = j.at("little_widths").get<std::array<int, 128>>();
	f.characters.fill({ { j.at("unknown_glyph").get<int>(), {} }, {} });
	for (int c = j.at("same_glyph")[0]; c <= j.at("same_glyph")[1].get<int>(); ++c) f.characters[static_cast<std::size_t>(c)].body.glyph = c;
	for (const auto& [code, c] : j.at("characters").items()) f.characters.at(static_cast<std::size_t>(std::stoi(code))) = character_of(c);
	return f;
}

} // namespace

// What the later directories have replaces what is in the first one.
GameData::GameData(const std::vector<std::string>& directories)
{
	const auto load = [&](const char* name) {
		Json j = load_file(directories.front(), name);
		for (std::size_t i = 1; i < directories.size(); ++i)
			if (const std::string changes = directories[i] + "/" + name; !embedded_file(changes).empty()) j.merge_patch(load_file(directories[i], name));
		return j;
	};
	for (const Json& e : load("entities.json")) {
		EntityLook& look = looks_.at(e.at("id").get<std::size_t>());
		look.name = e.at("name");
		if (e.contains("atlas")) look.atlas = atlas_named(e["atlas"]);
		if (e.contains("clip")) look.clip = clip_of(e["clip"]);
		if (e.contains("patrol")) {
			const Json& p = e["patrol"];
			look.patrol = PatrolClips{ clip_of(p.at("left")), clip_of(p.at("right")), clip_of(p.at("turn_left")), clip_of(p.at("turn_right")) };
		}
		look.lifetime = e.value("lifetime", 0);
		if (e.contains("intro")) {
			look.intro_atlas = atlas_named(e["intro"].at("atlas"));
			look.intro_until = e["intro"].at("until");
		}
	}

	const Json player = load("player.json");
	for (const auto& [name, a] : player.at("animations").items())
		actions_[a.at("id")] = { a.at("frames").get<std::vector<int>>(), a.value("hold_after", 0) };
	mirror = player.at("mirror").get<std::vector<int>>();
	walk_speed = player.at("walk_speed").get<std::vector<int>>();
	swim_speed = player.at("swim_speed").get<std::vector<int>>();
	surface_speed = player.at("surface_speed").get<std::vector<int>>();
	shield_front = { player.at("auras").at("shield").get<std::vector<int>>(), 2 };
	shield_loop = { player.at("auras").at("shield_loop").get<std::vector<int>>(), 2 };
	magic_loop = { player.at("auras").at("magic_loop").get<std::vector<int>>(), 2 };

	const Json t = load("tiles.json");
	solid_.assign(t.at("count").get<std::size_t>(), 0);
	for (const auto& [shape, ids] : t.at("solid_shapes").items()) {
		std::uint16_t mask = 0;
		int quarter = 0;
		for (char c : shape) {
			if (c == '/') continue;
			if (c == '#') mask = static_cast<std::uint16_t>(mask | 1u << quarter);
			++quarter;
		}
		if (quarter != 16) throw std::runtime_error("tiles.json: bad shape " + shape);
		for_ranges(ids, [&](int id) { solid_.at(static_cast<std::size_t>(id)) = mask; });
	}
	const Json& a = t.at("animations");
	const std::pair<const char*, TileClip*> clips[] = {
		{ "lava", &tiles.lava }, { "slime_trap", &tiles.slime_trap }, { "slime_trap_excited", &tiles.slime_trap_excited },
		{ "slime_drip", &tiles.slime_drip }, { "crusher", &tiles.crusher }, { "saw", &tiles.saw }, { "vanishing_block", &tiles.vanishing_block },
		{ "water_surface", &tiles.water_surface }, { "water", &tiles.water }, { "lightning", &tiles.lightning },
		{ "wind_left", &tiles.wind_left }, { "wind_right", &tiles.wind_right }, { "wind_up", &tiles.wind_up }, { "wind_down", &tiles.wind_down },
		{ "fan_left", &tiles.fan_left }, { "fan_right", &tiles.fan_right }, { "fan_up", &tiles.fan_up }, { "fan_down", &tiles.fan_down },
		{ "spring", &tiles.spring }, { "sea_background", &tiles.sea_background },
	};
	for (const auto& [name, clip] : clips) *clip = tile_clip_of(a.at(name));
	lightning_strikes = t.at("lightning_strikes").get<std::vector<int>>();

	const Json camera = load("camera.json");
	for (const auto& [name, s] : camera.at("shakes").items())
		for (const Json& o : s.at("offsets")) shakes[s.at("id")].push_back({ o[0].get<int>(), o[1].get<int>() });

	for (const Json& h : load("tutorial.json")) {
		TutorialHint hint{ h["columns"][0], h["columns"][1], h["rows"][0], h["rows"][1], {}, h["text"] };
		if (h.contains("treasures")) hint.treasures = h["treasures"].get<int>();
		tutorial.push_back(hint);
	}

	font = font_of(load("font.json"));

	sprites_[Atlas::Object] = sprites_of(load("atlas_object.json"));
	sprites_[Atlas::Element] = sprites_of(load("atlas_element.json"));
	sprites_[Atlas::Explosion] = sprites_of(load("atlas_explosion.json"));
	sprites_[Atlas::Blupi] = sprites_of(load("atlas_blupi.json"));
	for (Atlas other : { Atlas::Blupi2, Atlas::Blupi3, Atlas::Blupi4 }) sprites_[other] = sprites_[Atlas::Blupi];
}

const GameData& GameData::sb2()
{
	static const GameData data({ "sb2" });
	return data;
}

namespace {

const Rules kFirstGame{ .second_game = false, .folder = "sb1", .network_missions = 100, .network_mission_count = 10, .regions = 24, .first_demo = 200, .last_official_mission = 220, .doors = 100, .last_mission = 99, .final_missions = { 99 }, .golden_doors = 0, .golden_door_count = 10, .retires_old_tiles = false, .starts_always_apart = true, .marks_paths = false,
	.death_scenes = false, .surface_sounds = false, .treasure_trails = false,
	.light_things_drift_far = false, .glue_splashes = false, .careful_safe_places = false, .pause_stops_shaking = false, .leaves_walls = false, .glued_ticks = 90, .soft_bump_limit = -13,
	.lives_place = { -5, 417 }, .glue_place = { 420, 442 }, .glue_step = 6, .bomb_text_place = { 552, 452 },
	.air_gauge_place = { 184, 450 }, .power_gauge_place = { 312, 450 }, .ammo_counter = { 450, 430 }, .bomb_counter = { 520, 438 } };

Rules first_game_rules(Release release)
{
	Rules r = kFirstGame;
	r.release = release;
	r.marks_files = release != Release::Full;
	switch (release) {
	case Release::Full: break;
	case Release::Valueware:
		r.final_missions = { 1, 99 };       // The hall is the end.
		break;
	case Release::June1998:
		r.bubble_cycle = 100;
		r.second_bubbles = 38;
		r.all_blasts_shake = r.shaking_stays_on_map = r.names_missions = false;
		[[fallthrough]];
	case Release::Demo:
		r.final_missions = { 40 };
		r.counts_treasures_in_worlds = true;
		break;
	}
	return r;
}

} // namespace

const GameData& GameData::sb1(Release release)
{
	const auto made = [](Release r) {
		GameData d(first_game_directories(r));
		d.rules = first_game_rules(r);
		return d;
	};
	switch (release) {
	case Release::June1998: { static const GameData data = made(release); return data; }
	case Release::Demo: { static const GameData data = made(release); return data; }
	case Release::Valueware: { static const GameData data = made(release); return data; }
	default: { static const GameData data = made(release); return data; }
	}
}

const ActionClip* GameData::action(int id) const
{
	const auto it = actions_.find(id);
	return it == actions_.end() ? nullptr : &it->second;
}

const Sprite* GameData::sprite(Atlas atlas, int index) const
{
	const auto it = sprites_.find(atlas);
	if (it == sprites_.end() || index < 0 || index >= static_cast<int>(it->second.size())) return nullptr;
	return &it->second[static_cast<std::size_t>(index)];
}

} // namespace blupi
