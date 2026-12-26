// The whole historical game and the whole new one, with the same mouse and the
// same keys: screens, pictures, sounds, music and files must be the same.
#include "game/game.h"
#include "oracle/menu_oracle.h"
#include "picture.h"
#include "snapshot_of_world.h"
#include "which_game.h"

#include <algorithm>
#include <cstring>
#include <filesystem>
#include <format>
#include <fstream>
#include <iostream>
#include <map>
#include <random>

using namespace blupi;

namespace {

std::string lower(std::string s)
{
	std::ranges::transform(s, s.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
	return s;
}

class MemoryStorage final : public Storage {
public:
	std::optional<Bytes> read(Folder folder, const std::string& name) override
	{
		if (folder != Folder::Game) {
			const auto it = files.find(lower(name));
			return it == files.end() ? std::nullopt : std::optional(it->second);
		}
		return installed(lower(name));
	}
	bool write(Folder, const std::string& name, const Bytes& bytes) override { files[lower(name)] = bytes; return true; }
	void remove(Folder, const std::string& name) override { files.erase(lower(name)); }
	std::vector<std::string> list(Folder, const std::string& ending) override
	{
		std::vector<std::string> out;
		for (const auto& [name, bytes] : files)
			if (name.ends_with(ending)) out.push_back(name);
		return out;
	}

	static std::optional<Bytes> installed(const std::string& name)
	{
		static const auto all = [] {
			std::map<std::string, Bytes> m;
			for (const auto& e : std::filesystem::directory_iterator(missions_folder())) {
				std::ifstream in(e.path(), std::ios::binary);
				m[lower(e.path().filename().string())] = Bytes(std::istreambuf_iterator<char>(in), {});
			}
			return m;
		}();
		const auto it = all.find(name);
		return it == all.end() ? std::nullopt : std::optional(it->second);
	}

	std::map<std::string, Bytes> files;
};

struct ScreenNumber { ScreenId id; int number; const char* name; };
constexpr ScreenNumber kScreens[] = {
#define X(id, number) { ScreenId::id, number, #id },
	X(Intro1, 1589) X(Intro2, 1590) X(Title, 1524) X(Players, 1545) X(PlayerName, 1527) X(ClearPlayer, 1528) X(LoadGame, 1586) X(Settings, 1534)
	X(Connections, 1568) X(Sessions, 1571) X(NewSession, 1579) X(Lobby, 1576) X(Play, 1525) X(Stop, 1582) X(Help, 1583) X(SettingsInPlay, 1541)
	X(SaveGame, 1584) X(LoadGameInPlay, 1585) X(PlayMovie, 1536) X(WinMovie, 1537) X(WinMovieCustom, 1548) X(WinMovieNetwork, 1551)
	X(Lost, 1533) X(LostCustom, 1547) X(LostNetwork, 1549) X(Won, 1532) X(WonCustom, 1546) X(WonNetwork, 1550) X(MissionInfo, 1529) X(MissionName, 1558)
	X(ClearMission, 1561) X(Music, 1535) X(Background, 1542) X(ExportMission, 1559) X(ImportMission, 1560) X(Build, 1526) X(PlayTest, 1530) X(Goodbye, 1556)
#undef X
};
const ScreenNumber& number_of(ScreenId id) { return *std::ranges::find(kScreens, id, &ScreenNumber::id); }
std::string name_of(int number)
{
	const auto it = std::ranges::find(kScreens, number, &ScreenNumber::number);
	return it == std::end(kScreens) ? std::to_string(number) : it->name;
}

struct KeyNumber { KeyCode code; int number; };
constexpr KeyNumber kKeys[] = {
	{ KeyCode::Backspace, 0x08 }, { KeyCode::Enter, 0x0d }, { KeyCode::Shift, 0x10 }, { KeyCode::Control, 0x11 }, { KeyCode::Pause, 0x13 }, { KeyCode::Escape, 0x1b },
	{ KeyCode::Space, 0x20 }, { KeyCode::End, 0x23 }, { KeyCode::Home, 0x24 }, { KeyCode::Left, 0x25 }, { KeyCode::Up, 0x26 }, { KeyCode::Right, 0x27 }, { KeyCode::Down, 0x28 },
	{ KeyCode::Delete, 0x2e }, { KeyCode::F1, 0x70 }, { KeyCode::F2, 0x71 }, { KeyCode::F3, 0x72 }, { KeyCode::F4, 0x73 }, { KeyCode::F5, 0x74 }, { KeyCode::F6, 0x75 },
	{ KeyCode::F7, 0x76 }, { KeyCode::F8, 0x77 }, { KeyCode::Other, 0x90 },
};

constexpr const char* kCheats[] = { "xnjttjpo", "opendoors", "cleanall", "megablupi", "layegg", "killegg", "funskate", "givecopter", "jeepdrive", "alltreasure", "endgoal", "showsecret",
	"roundshield", "quicklollipop", "tenbombs", "birdlime", "drivetank", "powercharge", "hidedrink", "netpacked", "ynosmooth", "iovercraft", "udynamite", "wellkeys" };

bool locked() { return edition_of_test().release != Release::Full; }

Edition edition()
{
	Edition e = edition_of_test();
	if (!locked()) e.version = "1.0";       // What the surroundings of the old game say.
	return e;
}
Texts texts_of(const Edition& e) { return Texts(e.data().rules.folder, e.texts); }

class Comparison {
public:
	Comparison(unsigned seed, bool verbose) : rng_(seed), verbose_(verbose), old_(setup_of(texts_of(edition()))), new_(edition(), texts_of(edition()), storage_, connection_)
	{
		new_.start_movie = [](const std::string& m) { return m == "play001" || m == "win301"; };
		new_.set_pads(pads());
		move_pad();
		if (new_.edition.intro_screens) new_.open(ScreenId::Intro1);
		new_.take_sounds();
		old_.snapshot();
	}

	// True as long as both are the same.
	bool run(int events)
	{
		if (!check("start")) return false;
		for (int i = 0; i < events && !new_.over(); ++i) {
			old_.set_random(new_.world.random.state());
			old_.align_doors_word();
			if (original_loses_its_way()) return true;
			const std::string what = something();
			if (verbose_) std::cout << std::format("{}: {} -> {}\n", i, what, number_of(new_.screen()).name);
			if (original_loses_its_way()) return true;
			if (!check(what)) {
				std::cout << std::format("    after {} events\n", i + 1);
				if (verbose_)
					for (const auto& [name, bytes] : storage_.files) std::cout << std::format("    file \"{}\" of {} bytes\n", name, bytes.size());
				return false;
			}
			if (!new_.over()) ticks(1);             // Buttons change with the next picture only.
			if (original_loses_its_way()) return true;
			if (!check("a tick after the " + what)) return false;
			++compared;
		}
		return true;
	}

	// Where the original cannot be followed any more (docs/deviations.md): it
	// asks for its disc when a mission is not there, and after 27 minutes in
	// one mission of the first game its counters for the animations overflow.
	bool original_loses_its_way()
	{
		constexpr int kInsertDisc = 1543, kLastCount = 32700;
		if (old_.phase() == kInsertDisc && new_.screen() == ScreenId::Title) return true;
		// It cannot read back a mission it gave a name with ".xch" in the middle.
		if (new_.screen() == ScreenId::ImportMission)
			for (const auto& [name, bytes] : storage_.files)
				if (name.ends_with(".xch") && name.find(".xch") != name.rfind(".xch")) return true;
		if (!new_.edition.first_game) return false;
		return std::ranges::any_of(new_.world.entities, [](const Entity& e) { return e.kind != EntityKind::None && e.clip_time >= kLastCount - 30; });
	}

	static inline long compared = 0;
	static inline std::map<std::string, long> seen;

private:
	static std::vector<std::string> pads() { return { "Pad one", "Pad two" }; }
	static MenuOracle::Setup setup_of(const Texts& texts)
	{
		MenuOracle::Setup s;
		s.data = missions_folder().string();
		s.german = texts.code() == "de";
		for (int i = 0; i < 5000; ++i) s.texts[i] = texts[i];
		s.pads = pads();
		s.movies = { "play001", "win301" };
		return s;
	}

	int pick(int n) { return static_cast<int>(rng_() % static_cast<unsigned>(n)); }
	bool chance(int percent) { return pick(100) < percent; }

	std::string something()
	{
		const ScreenId id = new_.screen();
		if (new_.movie()) {
			switch (pick(4)) {
			case 0: key(KeyCode::Escape, 0x1B, true); return "Escape in the film";
			case 1: key(KeyCode::Enter, 0x0D, true); return "Enter in the film";
			case 2: key(KeyCode::Space, 0x20, true); key(KeyCode::Space, 0x20, false); return "Space in the film";
			default: break;
			}
			old_.movie_finished();
			new_.movie_finished();
			return "the film ends";
		}
		if (one_of(id, ScreenId::Play, ScreenId::PlayTest) && chance(80)) return ticks(1 + pick(20));
		if (one_of(id, ScreenId::Intro1, ScreenId::Intro2, ScreenId::Goodbye) && chance(60)) return ticks(1 + pick(30));
		if (id == ScreenId::Title && chance(1)) return ticks(1010);
		// Without help it would hardly ever get to the end of a mission.
		if (id == ScreenId::Play && chance(3)) {
			for (const char c : std::string_view("endgoal")) letter(c);
			return "word endgoal";
		}
		if (id == ScreenId::Players && chance(3)) {
			for (int i = 0; i < 10; ++i)
				for (const char c : std::string_view("killegg")) letter(c);
			return "no lives";
		}
		const int what = pick(100);
		if (what < 20) return ticks(1);
		if (what < 60) return click();
		if (what < 65) return move();
		if (what < 80) return some_key();
		if (what < 97) return type();
		if (what < 98) return cheat();
		return ticks(pick(30));
	}

	void move_pad()
	{
		const int x = pick(3), y = pick(3), buttons = chance(50) ? 0 : pick(16);
		old_.set_pad(x * 32767, y * 32767, buttons);
		new_.set_pad(GamePad{ .left = x == 0, .right = x == 2, .up = y == 0, .down = y == 2,
			.jump = (buttons & 1) != 0, .high_jump = (buttons & 2) != 0, .low = (buttons & 4) != 0, .fire = (buttons & 8) != 0 });
	}

	std::string ticks(int count)
	{
		for (int i = 0; i < count; ++i) {
			if (chance(15)) move_pad();
			old_.set_random(new_.world.random.state());
			old_.align_doors_word();
			old_.tick();
			new_.tick();
			ticked_ = true;
			if (i + 1 < count && !check(std::format("tick {} of {}", i + 1, count))) return "a tick";
		}
		return std::format("{} ticks", count);
	}

	std::string click()
	{
		const auto& buttons = ScreenLayouts::of_rules(new_.world.data.rules).of(new_.screen()).buttons;
		if (buttons.empty() || chance(new_.screen() == ScreenId::Build ? 50 : 5)) {
			position_ = { pick(660) - 10, pick(500) - 10 };
		} else {
			const ButtonLayout& b = buttons[static_cast<std::size_t>(pick(static_cast<int>(buttons.size())))];
			position_ = b.position + Point{ pick(42), pick(42) };
		}
		const bool right = chance(10), control = chance(10);
		press(true, right, control);
		for (int n = pick(4); n > 0; --n) {
			position_.x += pick(3) == 0 ? pick(80) : pick(5);
			moved(!right, right, control);
			if (chance(30)) {
				ticks(1);
				if (!check("a tick while a button is held")) return "a click";
			}
		}
		press(false, right, control);
		return std::format("{} click ending at {},{}", right ? "right" : "left", position_.x, position_.y);
	}
	void press(bool down, bool right, bool control)
	{
		ticked_ = false;
		const MouseState m{ position_, down && !right, down && right, control };
		old_.mouse(down ? MenuOracle::Mouse::Down : MenuOracle::Mouse::Up, right, position_.x, position_.y, m.left, m.right, control);
		if (down) new_.mouse_down(m);
		else new_.mouse_up(m);
	}
	void moved(bool left, bool right, bool control)
	{
		ticked_ = false;
		moved_ = true;
		old_.mouse(MenuOracle::Mouse::Move, false, position_.x, position_.y, left, right, control);
		new_.mouse_move({ position_, left, right, control });
	}
	std::string move()
	{
		position_ = { pick(640), pick(480) };
		moved(false, false, false);
		return std::format("mouse to {},{}", position_.x, position_.y);
	}

	void key(KeyCode code, int number, bool down)
	{
		ticked_ = false;
		old_.key(number, down);
		if (down) new_.key_down(code);
		else new_.key_up(code);
	}
	// In the first game Escape in the list of saved games led from the players
	// to the pause of a game that was not there (docs/deviations.md).
	bool leads_nowhere(KeyCode code) const { return new_.edition.first_game && new_.screen() == ScreenId::LoadGame && code == KeyCode::Escape; }
	std::string some_key()
	{
		if (chance(50)) {
			const KeyNumber& k = kKeys[pick(static_cast<int>(std::size(kKeys)))];
			const bool down = chance(60);
			if (new_.screen() == ScreenId::Connections && k.code == KeyCode::Enter) return "nothing";   // Without services it only stops what is silent.
			if (leads_nowhere(k.code)) return "nothing";
			key(k.code, k.number, down);
			return std::format("key {:#x} {}", k.number, down ? "down" : "up");
		}
		const KeyNumber& k = kKeys[pick(2) == 0 ? 1 : 5];
		if (new_.screen() == ScreenId::Players && k.code == KeyCode::Escape && !chance(10)) return "nothing";
		if (new_.screen() == ScreenId::Connections && k.code == KeyCode::Enter) return "nothing";
		if (leads_nowhere(k.code)) return "nothing";
		key(k.code, k.number, true);
		return k.code == KeyCode::Enter ? "Enter" : "Escape";
	}
	void letter(char c)
	{
		const auto code = static_cast<KeyCode>(static_cast<int>(KeyCode::A) + (c - 'a'));
		key(code, c - 'a' + 'A', true);
		old_.type(static_cast<unsigned char>(c));
		new_.type(c);
		key(code, c - 'a' + 'A', false);
	}
	std::string type()
	{
		if (chance(20)) {
			const int c = 32 + pick(224);           // Control characters do nothing now.
			old_.type(static_cast<unsigned char>(c));
			new_.type(static_cast<char>(c));
			return std::format("character {}", c);
		}
		const char c = static_cast<char>('a' + pick(26));
		letter(c);
		return std::format("letter {}", c);
	}
	std::string cheat()
	{
		const std::string word = kCheats[pick(static_cast<int>(std::size(kCheats)))];
		for (const char c : word) letter(c);
		return "word " + word;
	}

	bool check(const std::string& what)
	{
		if (failed_) return false;
		std::vector<std::string> diff;
		const auto same = [&](const char* name, const auto& a, const auto& b) {
			if (a != b) diff.push_back(std::format("{}: {} | {}", name, a, b));
		};
		const std::string name = number_of(new_.screen()).name;
		if (!new_.movie()) same("screen", name_of(old_.phase()), name);      // The original is one screen ahead then.
		same("film", old_.movie(), new_.movie().value_or(""));
		same("over", old_.closed(), new_.over());
		if (diff.empty() && !new_.over() && !new_.movie()) {
			++seen[name];
			const auto old_music = old_.music();
			const MusicState& music = new_.music();
			same("music", old_music.track, music.track);
			if (old_music.volume != 0) same("music playing", old_music.playing, music.playing);
			same("music volume", old_music.volume, new_.player.music_volume);
			same("sound volume", old_.sound_volume(), new_.player.sound_volume);
			if (new_.background() != "decor000" || old_.background() != "decor000") same("background", old_.background(), new_.background());

			if (moved_ && !ticked_) same("cursor", cursor_name(old_.cursor()), cursor_name(static_cast<int>(new_.cursor()) + 1));

			Snapshot a = old_.snapshot(), b = snapshot_of(new_.world);
			if (new_.world.time <= 2) share_random_phases(a, b);
			forget_remains(a);
			forget_remains(b);
			for (Snapshot* s : { &a, &b }) (*s)[Snapshot::seed] = 0;
			if (new_.screen() == ScreenId::Build) forget_blupi(a), forget_blupi(b);
			if (new_.screen() != last_screen_ || !ticked_) forget_lift(a), forget_lift(b);
			last_screen_ = new_.screen();
			share_trail(a, b);
			for (Snapshot* s : { &a, &b }) {
				if ((*s)[Snapshot::action_ouf] == 0) (*s)[Snapshot::time_ouf] = 0;
				if ((*s)[Snapshot::air_hidden] || new_.screen() == ScreenId::Build) (*s)[Snapshot::level] = 0;
				if (!is_death(static_cast<Action>((*s)[Snapshot::action]))) (*s)[Snapshot::restart] = 0;       // Whatever hurts him sets it.
				if ((*s)[Snapshot::power_hidden]) (*s)[Snapshot::time_shield] = 0;
			}
			std::erase_if(a.sounds, [](const SoundCall& c) { return c.sound == kFilmSound; });      // Belongs to the film now.
			if (!old_.shows_world()) {
				a = only_menu(a);
				b = only_menu(b);
			}
			const auto more = differences(a, b);
			diff.insert(diff.end(), more.begin(), more.end());

			if (ticked_ && !original_shows_wrong_button()) {
				DrawList list;
				new_.draw(list);
				const auto picture = compare_pictures(new_.world.data, old_.drawn(), list, old_.shows_world());
				diff.insert(diff.end(), picture.begin(), picture.end());
				if (std::ranges::any_of(list, [](const DrawCommand& c) { return std::holds_alternative<MapDraw>(c); })) {
					const auto map = compare_pictures(new_.world.data, old_.map_drawn(), new_.map()->scene);
					for (const std::string& line : map) diff.push_back("map " + line);
				}
			}
			compare_files(diff);
		}
		ticked_ = moved_ = false;
		if (diff.empty()) return true;
		failed_ = true;
		std::cout << std::format("{} ({}):\n", what, name);
		for (std::size_t i = 0; i < diff.size() && i < 12; ++i) std::cout << "    " << diff[i] << '\n';
		return false;
	}

	static const char* cursor_name(int number) { return number == 1 ? "arrow" : number == 2 ? "hand" : "none"; }
	// For a tall narrow world it highlights the button of the wide one.
	bool original_shows_wrong_button() const { return new_.screen() == ScreenId::Background && new_.world.mission.size == Point{ 0, kMapSize }; }
	// At the start of a mission treasures begin their animation at random. The
	// original had sorted them once more by then, so others got the same numbers.
	void share_random_phases(const Snapshot& a, Snapshot& b)
	{
		for (int i = 0; i < EntityStore::size(); ++i) {
			const auto at = static_cast<std::size_t>(i);
			if (a.entities[at][Snapshot::Kind] == 0 || a.entities[at][Snapshot::Kind] != b.entities[at][Snapshot::Kind]) continue;
			b.entities[at][Snapshot::ClipTime] = a.entities[at][Snapshot::ClipTime];
			new_.world.entities[i].clip_time = static_cast<std::int16_t>(a.entities[at][Snapshot::ClipTime]);
		}
	}
	// The place of the last trail stays from one game to the next in the
	// original, and counts only while something leaves trails.
	void share_trail(Snapshot& a, Snapshot& b)
	{
		using enum Snapshot::Field;
		if (a[shield] || a[power] || a[cloud] || a[hide]) return;
		a[pos_magic_x] = b[pos_magic_x];
		a[pos_magic_y] = b[pos_magic_y];
		old_.set_trail(b[pos_magic_x], b[pos_magic_y]);
	}
	// The original keeps the lift of the last game until the first tick.
	static void forget_lift(Snapshot& s) { s[Snapshot::lift] = -1; s[Snapshot::vector_x] = s[Snapshot::vector_y] = 0; }
	// He is not there while building.
	static void forget_blupi(Snapshot& s)
	{
		for (int f = Snapshot::x; f <= Snapshot::level; ++f) s.values[static_cast<std::size_t>(f)] = 0;
		s.fifo.clear();
	}
	// Beside the world only what the menus do with it.
	static Snapshot only_menu(const Snapshot& s)
	{
		Snapshot out;
		using enum Snapshot::Field;
		for (const auto f : { music, region, paused, size_x, size_y, lives, keys, helico_high, helico_low, jeep_high, jeep_low }) out[f] = s[f];
		out.title = s.title;
		out.sounds = s.sounds;
		out.doors = s.doors;
		return out;
	}

	void compare_files(std::vector<std::string>& diff)
	{
		const auto& old_files = old_.files();
		for (const auto& [name, bytes] : storage_.files) {
			const auto it = old_files.find(name);
			if (it == old_files.end()) diff.push_back(name + " was not written by the old game");
			else if (!same_content(name, it->second, bytes)) diff.push_back(std::format("{}: {} and {} bytes, {}", name, it->second.size(), bytes.size(), unequal_bytes(it->second, bytes)));
		}
		for (const auto& [name, bytes] : old_files)
			if (!storage_.files.contains(name) && MemoryStorage::installed(name) != bytes && !name.ends_with("-999.blp")) diff.push_back(name + " was not written by the new game");
	}
	static std::string unequal_bytes(const Bytes& a, const Bytes& b)
	{
		std::string s;
		for (std::size_t i = 0, n = 0; i < std::min(a.size(), b.size()) && n < 12; ++i)
			if (a[i] != b[i]) s += std::format("{}: {}|{} ", i, a[i], b[i]), ++n;
		return s;
	}
	static bool same_content(const std::string& name, const Bytes& a, const Bytes& b)
	{
		if (name.starts_with("s")) return a.size() == b.size();         // Compared elsewhere.
		const bool first_game = edition_of_test().first_game;       // Which also wrote whatever was in memory between its numbers.
		if (name.starts_with("info")) return a.size() == b.size() && save_player(*load_player(a, first_game), first_game) == save_player(*load_player(b, first_game), first_game);
		return without_idle_legs(a) == without_idle_legs(b);
	}
	// The preview of the original marked everything as standing at its start,
	// also what never travels. That has no meaning, but it was saved.
	static Bytes without_idle_legs(Bytes mission)
	{
		constexpr std::size_t kSize = 50468, kEntities = 200, kEntity = 48, kEnds = 12, kLeg = 36;
		if (mission.size() != kSize) return mission;
		for (std::size_t at = kSize - kEntities * kEntity; at < kSize; at += kEntity) {
			const auto ends = mission.begin() + static_cast<std::ptrdiff_t>(at + kEnds);
			if (std::equal(ends, ends + 8, ends + 8) && mission[at + kLeg] == 0) mission[at + kLeg] = 1;
		}
		return mission;
	}

	std::mt19937 rng_;
	bool verbose_;
	MemoryStorage storage_;
	NoConnection connection_;
	MenuOracle old_;
	Game new_;
	Point position_{ 320, 240 };
	bool ticked_ = false, moved_ = false, failed_ = false;
	ScreenId last_screen_ = ScreenId::Intro1;
	static constexpr int kFilmSound = 99;
};

} // namespace

int main(int argc, char** argv)
{
	int seeds = 20, first_seed = 1, events = 1000;
	bool verbose = false;
	for (int i = 1; i < argc; ++i) {
		const auto is = [&](const char* name) { return std::strcmp(argv[i], name) == 0; };
		if (is("--verbose")) verbose = true;
		else if (i + 1 < argc && is("--seeds")) seeds = std::atoi(argv[++i]);
		else if (i + 1 < argc && is("--first-seed")) first_seed = std::atoi(argv[++i]);
		else if (i + 1 < argc && is("--events")) events = std::atoi(argv[++i]);
	}
	int failures = 0;
	for (int s = first_seed; s < first_seed + seeds; ++s) {
		const auto run = std::make_unique<Comparison>(static_cast<unsigned>(s), verbose);
		if (run->run(events)) continue;
		++failures;
		std::cout << std::format("seed {} failed\n", s);
	}
	std::cout << std::format("{} runs, {} events compared, {} failures\nscreens:", seeds, Comparison::compared, failures);
	for (const ScreenNumber& s : kScreens) std::cout << std::format(" {} {}", s.name, Comparison::seen[s.name]);
	std::cout << '\n';
	return failures == 0 ? 0 : 1;
}
