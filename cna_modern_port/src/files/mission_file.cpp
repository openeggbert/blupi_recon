#include "files/mission_file.h"

namespace blupi {
namespace {

struct Version {
	int major, minor;
	bool before(int m) const { return major == 1 && minor < m; }
};
constexpr Version kCurrent{ 1, 3 };

constexpr std::size_t kTitleSize = 100;

void read_layer(BinaryReader& in, TileMap::Layer& layer)
{
	for (std::int16_t& t : layer) t = in.i16();
}

void write_layer(BinaryWriter& out, const TileMap::Layer& layer)
{
	for (std::int16_t t : layer) out.i16(t);
}

} // namespace

void read_entity(BinaryReader& in, Entity& e)
{
	e.kind = in.enum16<EntityKind>();
	e.advance_ticks = in.i16();
	e.return_ticks = in.i16();
	e.wait_at_start = in.i16();
	e.wait_at_end = in.i16();
	e.unused_in_file[0] = in.i16();
	e.start = in.point();
	e.end = in.point();
	e.position = in.point();
	e.leg = in.enum16<Leg>();
	e.leg_time = in.i16();
	e.clip_time = in.i16();
	e.atlas = in.enum16<Atlas>();
	e.sprite = in.i16();
	e.unused_in_file[1] = in.i16();
}

void write_entity(BinaryWriter& out, const Entity& e)
{
	out.enum16(e.kind);
	out.i16(e.advance_ticks);
	out.i16(e.return_ticks);
	out.i16(e.wait_at_start);
	out.i16(e.wait_at_end);
	out.i16(e.unused_in_file[0]);
	out.point(e.start);
	out.point(e.end);
	out.point(e.position);
	out.enum16(e.leg);
	out.i16(e.leg_time);
	out.i16(e.clip_time);
	out.enum16(e.atlas);
	out.i16(e.sprite);
	out.i16(e.unused_in_file[1]);
}

bool load_mission(World& w, std::span<const std::uint8_t> file, int number)
{
	w.clear();
	try {
		BinaryReader in(file);
		const int major = in.i16();
		const Version version{ major, in.i16() };
		const Rules& rules = w.data.rules;
		if (const bool marked = in.i32() != 0; rules.marks_files && !marked && number < rules.first_unmarked_mission) throw std::runtime_error("not for this edition");
		in.skip(196);
		MissionInfo& m = w.mission;
		w.camera.position = in.point();
		m.size = in.point();
		in.skip(2);                             // The number of the mission, never written.
		m.music = in.i16();
		m.region = in.i16();
		in.skip(102);
		for (StartPlace& s : m.starts) s.position = in.point();
		for (StartPlace& s : m.starts) s.facing = in.enum32<Facing>();
		m.title = in.text(kTitleSize);
		if (version.before(3) || !rules.names_missions) m.title.clear();
		in.skip(392);

		read_layer(in, w.tiles.front_layer());
		for (std::int16_t& t : w.tiles.front_layer())
			if (rules.retires_old_tiles && tile::within(t, 48, 67)) t = tile::kUnknownBlock;     // Tiles that were given up.
		if (!version.before(1)) read_layer(in, w.tiles.back_layer());
		const int count = version.before(2) ? kMaxEntities / 2 : kMaxEntities;
		if (count < kMaxEntities) w.entities.clear();
		for (int slot = 0; slot < count; ++slot) read_entity(in, w.entities[slot]);
		return true;
	} catch (const std::runtime_error&) {
		w.clear();
		return false;
	}
}

Bytes save_mission(const World& w)
{
	BinaryWriter out;
	out.i16(kCurrent.major);
	const Rules& rules = w.data.rules;
	out.i16(rules.names_missions ? kCurrent.minor : kCurrent.minor - 1);
	out.i32(rules.marks_files ? 1 : 0);
	out.zeros(196);
	const MissionInfo& m = w.mission;
	out.point(w.camera.position);
	out.point(m.size);
	out.i16(0);
	out.i16(m.music);
	out.i16(m.region);
	out.zeros(102);
	for (const StartPlace& s : m.starts) out.point(s.position);
	for (const StartPlace& s : m.starts) out.enum32(s.facing);
	out.text(rules.names_missions ? m.title : std::string{}, kTitleSize);
	out.zeros(392);
	write_layer(out, w.tiles.front_layer());
	write_layer(out, w.tiles.back_layer());
	for (const Entity& e : w.entities) write_entity(out, e);
	return out.take();
}

} // namespace blupi
