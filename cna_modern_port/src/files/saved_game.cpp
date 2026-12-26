// The saved game: one list of its parts, read or written in the same order.
#include "files/mission_file.h"

#include "sim/flight.h"

#include <functional>

namespace blupi {

void read_entity(BinaryReader& in, Entity& e);
void write_entity(BinaryWriter& out, const Entity& e);

namespace {

// The first game saved less: no marks of ways, no keys for doors, fewer ways to move.
constexpr int kFileSize = 57008, kFirstGameFileSize = 54416;
constexpr int kMajor = 1, kMinor = 4, kFirstGameMinor = 2;
constexpr int file_size(const Rules& r) { return r.second_game ? kFileSize : kFirstGameFileSize; }
constexpr std::size_t kTitleSize = 100;
constexpr std::size_t kSpareBytes = 200;            // Left between the parts for later additions.

// Both have the same shape, so that load and save cannot disagree.
class Reading {
public:
	static constexpr bool kReads = true;
	explicit Reading(BinaryReader& in) : in_(in) {}
	void number(int& v) { v = in_.i32(); }
	void flag(bool& v) { v = in_.flag(); }
	void point(Point& p) { p = in_.point(); }
	void byte(std::uint8_t& v) { v = in_.u8(); }
	void tile(std::int16_t& v) { v = in_.i16(); }
	void entity(Entity& e) { read_entity(in_, e); }
	void text(std::string& s, std::size_t size) { s = in_.text(size); }
	void spare(std::size_t bytes) { in_.skip(bytes); }
private:
	BinaryReader& in_;
};

class Writing {
public:
	static constexpr bool kReads = false;
	explicit Writing(BinaryWriter& out) : out_(out) {}
	void number(int v) { out_.i32(v); }
	void flag(bool v) { out_.flag(v); }
	void point(Point p) { out_.point(p); }
	void byte(std::uint8_t v) { out_.u8(v); }
	void tile(std::int16_t v) { out_.i16(v); }
	void entity(const Entity& e) { write_entity(out_, e); }
	void text(const std::string& s, std::size_t size) { out_.text(s, size); }
	void spare(std::size_t bytes) { out_.zeros(bytes); }
private:
	BinaryWriter& out_;
};

template <class File, class E> void choice(File& f, E& value)
{
	int n = static_cast<int>(value);
	f.number(n);
	value = static_cast<E>(n);
}

// The file has a flag for each way of moving and each power. The first one set counts.
template <class File, class E> void one_flag(File& f, E& value, E which, E otherwise)
{
	bool on = value == which;
	f.flag(on);
	if constexpr (File::kReads) if (on && value == otherwise) value = which;
}

template <class File> void header(File& f, int& size, int& major, int& minor, int mark = 0)
{
	f.number(size);
	f.number(major);
	f.number(minor);
	f.number(mark);             // Of the locked editions.
	f.spare(196);
}

template <class File> void marks(File& f, CellMarks& cells, bool known)
{
	if constexpr (File::kReads) cells.clear();
	for (int y = 0; y < kMapSize; ++y) {
		for (int first = 0; first < CellMarks::kBytesPerRow * 8; first += 8) {
			std::uint8_t bits = 0;
			for (int i = 0; i < 8; ++i)
				if (cells.marked({ first + i, y })) bits = static_cast<std::uint8_t>(bits | 1 << i);
			f.byte(bits);
			if constexpr (File::kReads)
				for (int i = 0; i < 8; ++i)
					if (known && (bits >> i & 1) != 0) cells.mark({ first + i, y });
		}
	}
}

template <class File> void slots(File& f, std::vector<int>& list)
{
	int count = static_cast<int>(list.size());
	f.number(count);
	if constexpr (File::kReads) list.assign(static_cast<std::size_t>(std::clamp(count, 0, kMaxEntities)), 0);
	for (std::size_t i = 0; i < kMaxEntities; ++i) {
		int slot = i < list.size() ? list[i] : 0;
		f.number(slot);
		if (i < list.size()) list[i] = std::clamp(slot, 0, kMaxEntities - 1);
	}
}

int stage_number(Stage s) { return s == Stage::Build ? 1526 : s == Stage::PlayTest ? 1530 : 1525; }

template <class File> void blupi_himself(File& f, Player& b, bool second_game)
{
	int unused = 0;
	Mode mode = File::kReads ? Mode::OnFoot : b.mode;
	Power power = File::kReads ? Power::None : b.power;
	const auto ride = [&](Mode m) { one_flag(f, mode, m, Mode::OnFoot); };
	const auto magic = [&](Power p) { one_flag(f, power, p, Power::None); };

	f.point(b.position);
	f.point(b.safe_place);
	choice(f, b.action);
	choice(f, b.facing);
	f.number(b.action_time);
	f.point(b.velocity);
	f.number(b.sprite);
	f.number(unused);                       // The effect he was drawn with; follows from the rest.
	choice(f, b.atlas);
	f.point(b.lift_motion);
	f.number(b.lift);
	f.flag(b.in_control);
	f.flag(b.airborne);
	ride(Mode::Helicopter);
	ride(Mode::Jeep);
	ride(Mode::Tank);
	ride(Mode::Skateboard);
	ride(Mode::Swimming);
	ride(Mode::Surfacing);
	f.flag(b.in_wind);
	ride(Mode::Hanging);
	f.flag(b.bumped_head);
	magic(Power::Shield);
	magic(Power::Lollipop);
	magic(Power::Cloud);
	magic(Power::Invisible);
	f.point(b.left_vehicle_at);
	f.point(b.trail_position);
	f.flag(b.restart_at_safe_place);
	f.flag(b.in_front);
	f.number(b.glue_ammo);
	if (second_game) f.number(b.door_keys);
	f.number(b.bombs);
	f.number(b.bar_pause);
	f.number(b.power_time);
	f.number(b.fire_pause);
	f.number(b.pending_time);
	choice(f, b.pending_gesture);
	f.number(b.safe_trail_length);
	b.safe_trail_length = std::clamp(b.safe_trail_length, 0, static_cast<int>(b.safe_trail.size()));
	for (Point& p : b.safe_trail) f.point(p);
	if (second_game) {
		f.flag(b.inverted);
		ride(Mode::Balloon);
		ride(Mode::Hovercraft);
		ride(Mode::Crushed);
		f.number(b.lift_pause);
		f.number(b.dynamite);
		f.spare(164);
	} else {
		f.spare(200);
	}
	if constexpr (File::kReads) {
		b.mode = mode;
		b.power = power;
	}
}

template <class File> void flight(File& f, Flight& flight)
{
	f.number(flight.sprite);
	choice(f, flight.atlas);
	f.number(flight.time);
	f.number(flight.duration);
	f.point(flight.start);
	f.point(flight.end);
	if constexpr (File::kReads) flight.cargo = cargo_with_sprite(flight.sprite);
}

template <class File> void whole_file(File& f, World& w)
{
	const bool second_game = w.data.rules.second_game;
	int size = file_size(w.data.rules), major = kMajor, minor = second_game ? kMinor : kFirstGameMinor, unused = 0;
	bool unused_flag = false;
	header(f, size, major, minor, w.data.rules.marks_files ? 1 : 0);
	if (size != file_size(w.data.rules)) throw std::runtime_error("not a saved game");
	for (std::int16_t& t : w.tiles.front_layer()) f.tile(t);
	for (std::int16_t& t : w.tiles.back_layer()) f.tile(t);
	if (second_game) {
		marks(f, w.ball_path, minor >= 3);
		marks(f, w.travel_path, minor >= 4);
	}
	for (Entity& e : w.entities) f.entity(e);
	f.spare(kSpareBytes);

	f.point(w.camera.position);
	f.point(w.mission.size);
	int stage = stage_number(w.stage);
	f.number(stage);
	f.number(w.progress.outcome);
	f.number(w.mission.music);
	f.number(w.mission.region);
	f.number(w.time);
	f.text(w.mission.title, kTitleSize);
	f.spare(kSpareBytes);

	slots(f, w.crates);
	slots(f, w.crate_stack);
	f.spare(kSpareBytes);

	blupi_himself(f, w.player, second_game);
	for (StartPlace& s : w.mission.starts) f.point(s.position);
	for (StartPlace& s : w.mission.starts) choice(f, s.facing);
	f.spare(kSpareBytes);

	Gauge* const gauges[] = { &w.air_gauge, &w.power_gauge };
	for (Gauge* g : gauges) {
		bool hidden = !g->visible;
		f.flag(hidden);
		g->visible = !hidden;
	}
	for (Gauge* g : gauges) f.number(g->style);
	for (Gauge* g : gauges) f.number(g->level);
	f.number(w.player.air);
	f.number(unused);
	f.spare(kSpareBytes);

	f.flag(w.engines.helicopter_high);
	f.flag(w.engines.helicopter_low);
	f.flag(w.engines.jeep_high);
	f.flag(w.engines.jeep_low);
	f.spare(kSpareBytes);

	f.flag(w.progress.found_golden_key);
	f.flag(w.progress.custom_mission);
	f.flag(w.cheats.all_doors_open);
	f.flag(w.cheats.invincible);
	f.flag(w.cheats.show_secrets);
	f.flag(w.played_with_pad);
	f.flag(unused_flag);
	f.number(w.progress.mission);
	if (second_game) {
		for (std::uint8_t& d : w.progress.doors) f.byte(d);
	} else {
		for (int i = 0; i < w.data.rules.doors; ++i) {
			std::int16_t door = w.progress.doors[static_cast<std::size_t>(i)];
			f.tile(door);
			w.progress.doors[static_cast<std::size_t>(i)] = static_cast<std::uint8_t>(door);
		}
	}
	f.number(w.progress.lives);
	f.number(w.progress.treasures);
	f.number(w.progress.total_treasures);
	f.number(w.progress.goal_pause);
	f.spare(kSpareBytes);

	f.flag(unused_flag);
	f.point(w.camera.target);
	f.point(w.camera.look);
	f.spare(kSpareBytes);

	flight(f, w.flight);
	f.spare(kSpareBytes);

	choice(f, w.camera.shake);
	f.number(w.camera.shake_time);
	f.spare(kSpareBytes);
}

} // namespace

bool load_game(World& w, std::span<const std::uint8_t> file)
{
	if (file.size() < static_cast<std::size_t>(file_size(w.data.rules))) return false;
	try {
		BinaryReader in(file);
		Reading reading(in);
		whole_file(reading, w);
		return true;
	} catch (const std::runtime_error&) {
		return false;
	}
}

Bytes save_game(const World& w)
{
	World copy = w;
	BinaryWriter out;
	Writing writing(out);
	whole_file(writing, copy);
	return out.take();
}

std::optional<SavedGameSummary> read_summary(std::span<const std::uint8_t> file, const GameData& data)
{
	World w(data);
	if (!load_game(w, file)) return {};
	const Progress& p = w.progress;
	const auto open = std::ranges::count(p.doors, 0);
	return SavedGameSummary{ p.mission, p.custom_mission, static_cast<int>(open), p.lives, p.treasures, p.total_treasures };
}

} // namespace blupi
