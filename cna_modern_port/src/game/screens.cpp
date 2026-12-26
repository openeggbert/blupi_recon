// All screens but those for several players. What is always the same on them is
// in screens.json; here is what depends on the state of the game.
#include "files/mission_file.h"
#include "game/screen.h"

#include <algorithm>

namespace blupi {
namespace {

constexpr int kPlayers = 8, kSlots = 6, kRow = 40;
constexpr const char* kExchangeEnding = ".xch";

void draw_map(Page& page, const Game& game, Point p)
{
	if (game.map()) page.out.push_back(MapDraw{ p });
}

// --- Before a game

class TitleScreen : public Screen {
public:
	using Screen::Screen;
	void act(Act a, int) override { if (a == Act::Demo) game_.start_demo(0); }
	void draw(Page& page) const override
	{
		const std::string& badge = game_.edition.badge;
		page.text({ 414, badge.empty() ? 446 : 437 }, game_.edition.version, TextStyle::Little);
		page.text({ 414, 450 }, badge, TextStyle::Gold);
	}
};

class IntroScreen : public Screen {
public:
	using Screen::Screen;
	void tick() override { if (++ticks_ > 3 * kTicksPerSecond) next(); }
	bool key(KeyCode) override { next(); return true; }

private:
	void next() { game_.open(id_ == ScreenId::Intro1 ? ScreenId::Intro2 : ScreenId::Title); }
	int ticks_ = 0;
};

class PlayersScreen : public Screen {
public:
	PlayersScreen(Game& game, ScreenId id) : Screen(game, id)
	{
		const Texts& texts = game.texts;
		for (std::size_t i = 0; i < names_.size(); ++i) {
			exists_[i] = game.load_player(static_cast<int>(i) + 1);
			if (!exists_[i]) {
				names_[i] = texts[text_id::kFreePlayer];
				continue;
			}
			const int doors = game.player.open_doors();
			names_[i] = game.player.name;
			if (doors > 0) names_[i] += texts.fill(doors == 1 ? text_id::kOneDoorOpen : text_id::kDoorsOpen, doors);
		}
		choose(game.player_number);
	}
	void act(Act a, int index) override
	{
		if (a == Act::Choose) choose(index + 1);
		if (a == Act::PlayStory) {
			game_.kind = MissionKind::Story;
			game_.player.mission = 1;
			game_.open(ScreenId::Play);
		}
		if (a == Act::CustomMissions) {
			game_.kind = MissionKind::Custom;
			game_.open(ScreenId::MissionInfo);
		}
	}
	void draw(Page& page) const override
	{
		page.text({ 510, 465 }, game_.edition.credit, TextStyle::Little);
		for (std::size_t i = 0; i < names_.size(); ++i) page.text({ 110, 69 + kRow * static_cast<int>(i) }, names_[i]);
	}

private:
	void choose(int number)
	{
		game_.player_number = number;
		game_.load_player(number);
		show_only(Act::Choose, number - 1, kPlayers);
		button({ ScreenId::ClearPlayer }).enabled = exists_[static_cast<std::size_t>(number - 1)];
	}

	std::array<std::string, kPlayers> names_;
	std::array<bool, kPlayers> exists_{};
};

// A screen where something gets a name.
class NamingScreen : public Screen {
public:
	using Screen::Screen;
	bool edit(KeyCode k) override { return field_.key(k); }
	void type(char c) override { field_.type(c); }
	bool writes() const override { return true; }
	void tick() override { field_.tick(); }
	void draw(Page& page) const override { field_.draw(page.out, page.font, { kViewWidth / 2, 232 }); }

protected:
	TextField field_;
};

class PlayerNameScreen : public NamingScreen {
public:
	PlayerNameScreen(Game& game, ScreenId id) : NamingScreen(game, id) { field_.set(game.player.name); }
	void act(Act a, int) override
	{
		if (a != Act::Confirm) return;
		game_.player.name = field_.text();
		game_.open(ScreenId::Players);
	}
};

class MissionNameScreen : public NamingScreen {
public:
	MissionNameScreen(Game& game, ScreenId id) : NamingScreen(game, id) { field_.set(game.world.mission.title); }
	void act(Act a, int) override
	{
		if (a != Act::Confirm) return;
		game_.world.mission.title = field_.text();
		game_.open(ScreenId::MissionInfo);
	}
};

class ClearPlayerScreen : public Screen {
public:
	using Screen::Screen;
	void act(Act a, int) override
	{
		if (a != Act::Confirm) return;
		game_.remove_player();
		game_.open(ScreenId::Players);
	}
	void draw(Page& page) const override { page.centred({ kViewWidth / 2, 230 }, game_.player.name + " ?"); }
};

class SettingsScreen : public Screen {
public:
	SettingsScreen(Game& game, ScreenId id) : Screen(game, id) { tick(); }

	void act(Act a, int index) override
	{
		PlayerProfile& p = game_.player;
		const auto change = [](int& volume, int by) { volume = std::clamp(volume + by, 0, kMaxVolume); };
		switch (a) {
		case Act::SoundQuieter: change(p.sound_volume, -1); break;
		case Act::SoundLouder: change(p.sound_volume, 1); break;
		case Act::MusicQuieter:
		case Act::MusicLouder:
			change(p.music_volume, a == Act::MusicLouder ? 1 : -1);
			game_.music_.suspend();
			break;
		case Act::Backgrounds256: game_.true_backgrounds = false; break;
		case Act::BackgroundsTrue: game_.true_backgrounds = true; break;
		case Act::Scenery256: game_.true_scenery = false; break;
		case Act::SceneryTrue: game_.true_scenery = true; break;
		case Act::Choose: game_.input_device = index; break;
		default: break;
		}
	}
	void tick() override
	{
		const PlayerProfile& p = game_.player;
		button(Act::SoundQuieter).enabled = p.sound_volume > 0;
		button(Act::SoundLouder).enabled = p.sound_volume < kMaxVolume;
		button(Act::MusicQuieter).enabled = p.music_volume > 0;
		button(Act::MusicLouder).enabled = p.music_volume < kMaxVolume;
		if (!game_.edition.first_game) choose_colours();
		show_only(Act::Choose, game_.input_device, kDevices);
		for (int i = 1; i < kDevices; ++i) button(Act::Choose, i).hidden = i > static_cast<int>(game_.pads().size());
	}
	void draw(Page& page) const override
	{
		page.text({ 160, 122 }, std::to_string(game_.player.sound_volume));
		page.text({ 160, 232 }, std::to_string(game_.player.music_volume));
		if (const auto films = layout().places.find("films"); films != layout().places.end())
			page.text(films->second, page.texts[game_.start_movie && game_.player.movies ? text_id::kYes : text_id::kNo]);
		for (std::size_t i = 0; i < game_.pads().size() && i + 1 < kDevices; ++i) page.text({ 420, 162 + kRow * static_cast<int>(i) }, game_.pads()[i]);
	}

private:
	void choose_colours()
	{
		button(Act::Backgrounds256).select(!game_.true_backgrounds);
		button(Act::BackgroundsTrue).select(game_.true_backgrounds);
		button(Act::Scenery256).select(!game_.true_scenery);
		button(Act::SceneryTrue).select(game_.true_scenery);
	}

	static constexpr int kDevices = 6;      // The keyboard and five pads.
};

// --- Playing

class PlayScreen : public Screen {
public:
	using Screen::Screen;
	void act(Act a, int) override
	{
		if (a != Act::Cancel) return;
		int& mission = game_.player.mission;
		if (game_.kind == MissionKind::Story && mission == 1) return game_.open(ScreenId::Players);
		const bool short_way = !one_of(game_.edition.release, Release::June1998, Release::Demo);
		if (short_way && game_.kind == MissionKind::Story && mission % 10 == 0 && mission != 10) {     // The hall of a world.
			mission = 1;
			return game_.play_again();
		}
		game_.open(ScreenId::Stop);
	}
	void draw(Page& page) const override
	{
		const World* w = game_.shown_world();
		if (!w) return;
		if (w->paused) {
			if ((w->time + 1) % 20 < 15) draw_centred(page.out, page.font, Point{ kViewWidth / 2, kViewHeight / 2 }, page.texts[text_id::kPause]);
		} else {
			if (game_.recording()) page.text({ 10, 10 }, page.texts[text_id::kRecording], TextStyle::Gold);
			if (game_.demo_playing()) page.text({ 10, 10 }, page.texts[text_id::kDemo], TextStyle::Gold);
		}
		if (game_.player.speed > 1) page.text({ 64, kViewHeight - 15 }, std::format("x{}", game_.player.speed));
	}
};

class StopScreen : public Screen {
public:
	StopScreen(Game& game, ScreenId id) : Screen(game, id)
	{
		const bool alone = game.kind != MissionKind::Network;
		button({ ScreenId::SaveGame }).enabled = alone;
		button({ ScreenId::LoadGameInPlay }).enabled = alone;
	}
	void act(Act a, int) override
	{
		if (a != Act::LeaveMission) return;
		int& mission = game_.player.mission;
		switch (game_.kind) {
		case MissionKind::Story:
			if (mission == 1) return game_.open(ScreenId::Players);
			mission = mission == 99 || mission % 10 == 0 ? 1 : mission / 10 * 10;
			return game_.play_again();
		case MissionKind::Network:
			game_.abandon_network_mission();
			return game_.open(ScreenId::Players);
		case MissionKind::Custom:
			return game_.open(ScreenId::MissionInfo);
		}
	}
};

class HelpScreen : public Screen {
public:
	using Screen::Screen;
	void draw(Page& page) const override
	{
		// German words are long: in the first game what a key does stands below it.
		const bool two_rows = game_.edition.first_game && page.texts.code() == "de";
		int y = two_rows ? 120 : 140;
		for (int i = 0; i < text_id::kHelpLines; ++i) {
			const int text = text_id::kHelpKeys + 3 * i;
			page.text({ 110, y }, page.texts[game_.input_device == 0 ? text : text + 1], TextStyle::Gold);
			if (two_rows) y += 13;
			page.text({ two_rows ? 160 : 230, y }, page.texts[text + 2]);
			y += two_rows ? 18 : 20;
		}
	}
};

class SavedGamesScreen : public Screen {
public:
	SavedGamesScreen(Game& game, ScreenId id) : Screen(game, id), slot_(game.last_slot)
	{
		for (int i = 0; i < kSlots; ++i) {
			const auto file = game.read_saved_game(i);
			const auto summary = file ? read_summary(*file, game_.world.data) : std::nullopt;
			exists_[at(i)] = summary.has_value();
			lines_[at(i)] = summary ? in_words(*summary) : game.texts[text_id::kFreeSlot];
			if (!summary && id != ScreenId::SaveGame) button(Act::Choose, i).enabled = false;
		}
		show(slot_);
		button(Act::Confirm).enabled = slot_ >= 0 && exists_[at(slot_)];
	}
	void act(Act a, int index) override
	{
		if (a == Act::Choose) {
			show(index);
			button(Act::Confirm).enabled = true;
		}
		if (a != Act::Confirm || slot_ < 0) return;
		if (id_ == ScreenId::SaveGame ? game_.save_to(slot_) : game_.load_from(slot_)) game_.open(ScreenId::Play);
	}
	void draw(Page& page) const override
	{
		for (int i = 0; i < kSlots; ++i) {
			const int y = 122 + kRow * i;
			const bool chosen = i == slot_;
			page.text({ 296, y }, std::to_string(i + 1), chosen ? TextStyle::Gold : TextStyle::White);
			const std::string& s = lines_[at(i)];
			const auto end = s.find('\n');
			const TextStyle style = chosen ? TextStyle::Slim : TextStyle::White;
			if (end == std::string::npos) {
				page.text({ 330, y }, s, style);
			} else {
				page.text({ 330, y - 8 }, s.substr(0, end), style);
				page.text({ 330, y + 8 }, s.substr(end + 1), style);
			}
		}
		if (slot_ >= 0 && exists_[at(slot_)]) draw_map(page, game_, layout().places.at("map"));
	}

private:
	static std::size_t at(int slot) { return static_cast<std::size_t>(slot); }
	void show(int slot)
	{
		slot_ = slot;
		show_only(Act::Choose, slot, kSlots);
		if (slot < 0 || !exists_[at(slot)]) return;
		World saved = game_.world;
		if (load_game(saved, *game_.read_saved_game(slot))) game_.make_map(saved, false);
	}
	std::string in_words(const SavedGameSummary& s) const
	{
		using namespace text_id;
		const Texts& t = game_.texts;
		if (s.custom_mission) return t.fill(kSavedCustom, s.mission, s.treasures, s.total_treasures);
		if (s.mission == 99) return t.fill(kSavedLast, s.open_doors, s.lives, s.treasures, s.total_treasures);
		if (s.mission < 99) return t.fill(kSavedWorld + s.mission / 10, s.mission % 10, s.open_doors, s.lives, s.treasures, s.total_treasures);
		return t.fill(kSavedOther, s.mission, s.open_doors, s.lives, s.treasures, s.total_treasures);
	}

	int slot_;
	std::array<std::string, kSlots> lines_;
	std::array<bool, kSlots> exists_{};
};

class EndScreen : public Screen {
public:
	using Screen::Screen;
	void draw(Page& page) const override
	{
		const bool won = one_of(id_, ScreenId::Won, ScreenId::WonCustom, ScreenId::WonNetwork);
		page.text({ 50, 424 }, page.texts[(won ? text_id::kWon : text_id::kLost) + game_.mission_number() % text_id::kEndings]);
	}
};

class GoodbyeScreen : public Screen {
public:
	using Screen::Screen;
	bool key(KeyCode) override { game_.quit(); return true; }
	void mouse_up(const MouseState&) override { game_.quit(); }
};

// --- Making missions

std::string title_or(const Game& game, int text)
{
	const std::string& title = game.world.mission.title;
	return title.empty() ? game.texts[text] : title;
}

class MissionInfoScreen : public Screen {
public:
	MissionInfoScreen(Game& game, ScreenId id) : Screen(game, id)
	{
		button(Act::Previous).enabled = game.mission_number() != 1;
		button(Act::Next).enabled = game.mission_number() < last_mission();
		button({ ScreenId::ExportMission }).enabled = game.mission_found;
		button({ ScreenId::ImportMission }).enabled = !game.mission_found;
		button({ ScreenId::ClearMission }).enabled = game.mission_found;
		button({ ScreenId::PlayMovie }).enabled = game.mission_found;
	}
	void act(Act a, int) override
	{
		const int step = game_.keys().has(Key::Jump) ? 10 : 1;
		int& number = game_.number_in_kind();
		if (a == Act::Previous) number = std::max(number - step, 1);
		if (a == Act::Next) number = std::min(number + step, last_mission());
		if (one_of(a, Act::Previous, Act::Next)) game_.open(ScreenId::MissionInfo);
	}
	void draw(Page& page) const override
	{
		if (game_.mission_found) draw_map(page, game_, { 148, 96 });
		page.centred({ 250, 106 }, page.texts.fill(text_id::kMissionNumber, game_.mission_number()), TextStyle::Gold);
		page.centred(layout().places.at("title"), title_or(game_, text_id::kNoName));
	}

private:
	int last_mission() const { return game_.player.edits_official_missions ? game_.world.data.rules.last_official_mission : 20; }
};

class ClearMissionScreen : public Screen {
public:
	using Screen::Screen;
	void act(Act a, int) override
	{
		if (a != Act::Confirm) return;
		game_.storage.remove(Folder::User, game_.own_mission_file());
		game_.open(ScreenId::MissionInfo);
	}
	void draw(Page& page) const override
	{
		page.centred({ kViewWidth / 2, 210 }, page.texts.fill(text_id::kDeleteMission, game_.mission_number()));
		page.centred({ kViewWidth / 2, 230 }, title_or(game_, text_id::kNoName) + " ?");
	}
};

class MusicScreen : public Screen {
public:
	MusicScreen(Game& game, ScreenId id) : Screen(game, id) { show_only(Act::Choose, game.world.mission.music, kTracks + 1); }
	void act(Act a, int index) override
	{
		if (a != Act::Choose) return;
		game_.world.mission.music = index;
		game_.open(id_);                    // Plays it.
	}

private:
	static constexpr int kTracks = 10;
};

class BackgroundScreen : public Screen {
public:
	BackgroundScreen(Game& game, ScreenId id) : Screen(game, id)
	{
		show_only(Act::Choose, game.world.mission.region, game.world.data.rules.regions);
		const Point size = game.world.mission.size;
		const auto it = std::ranges::find(kSizes, Point{ size.x == kMapSize ? kMapSize : 0, size.y == kMapSize ? kMapSize : 0 });
		show_only(Act::Size, static_cast<int>(it - std::begin(kSizes)), static_cast<int>(std::size(kSizes)));
	}
	void act(Act a, int index) override
	{
		if (a == Act::Choose) {
			game_.world.mission.region = index;
			game_.open(id_);
		}
		if (a == Act::Size) {
			game_.world.mission.size = kSizes[index];
			show_only(Act::Size, index, static_cast<int>(std::size(kSizes)));
		}
	}

private:
	static constexpr Point kSizes[] = { { kMapSize, kMapSize }, { kMapSize, 0 }, { 0, kMapSize }, { 0, 0 } };
};

class ExportScreen : public Screen {
public:
	ExportScreen(Game& game, ScreenId id) : Screen(game, id), files_(game.storage.list(Folder::Exchange, kExchangeEnding))
	{
		const std::string& title = game.world.mission.title;
		const std::string name = title.empty() ? game.texts.fill(text_id::kMissionFileName, game.mission_number()) : title;
		field_.set(name + kExchangeEnding, name.size());
		turn(0);
	}
	bool edit(KeyCode k) override { return field_.key(k); }
	void type(char c) override { field_.type(c); }
	bool writes() const override { return true; }
	void tick() override { field_.tick(); }
	void act(Act a, int) override
	{
		if (a == Act::PageUp) turn(first_ - kRows);
		if (a == Act::PageDown) turn(first_ + kRows);
		if (a != Act::Confirm) return;
		std::string name = field_.text();
		if (!name.ends_with(kExchangeEnding)) name += kExchangeEnding;
		if (const auto mission = game_.read_own_mission()) game_.storage.write(Folder::Exchange, name, *mission);
		game_.open(ScreenId::MissionInfo);
	}
	void draw(Page& page) const override
	{
		for (int i = 0; i < kRows && first_ + i < count(); ++i) page.text({ 190, 107 + 16 * i }, shortened(files_[static_cast<std::size_t>(first_ + i)], 32));
		field_.draw(page.out, page.font, { 320, 333 });
	}

private:
	static constexpr int kRows = 12;
	int count() const { return static_cast<int>(files_.size()); }
	void turn(int first)
	{
		first_ = std::max(first, 0);
		button(Act::PageUp).hidden = first_ == 0;
		button(Act::PageDown).hidden = first_ + kRows >= count();
	}

	std::vector<std::string> files_;
	int first_ = 0;
	TextField field_;
};

class ImportScreen : public ListScreen {
public:
	ImportScreen(Game& game, ScreenId id) : ListScreen(game, id, { 240, 122 }, 26)
	{
		set_items(game.storage.list(Folder::Exchange, kExchangeEnding));
		button(Act::Confirm).enabled = !items().empty();
	}

private:
	void confirm(int chosen) override
	{
		if (const auto mission = game_.storage.read(Folder::Exchange, items()[static_cast<std::size_t>(chosen)]))
			game_.storage.write(Folder::User, game_.own_mission_file(), *mission);
		game_.open(ScreenId::MissionInfo);
	}
};

class BuildScreen : public Screen {
public:
	BuildScreen(Game& game, ScreenId id) : Screen(game, id)
	{
		constexpr std::size_t kForEveryone = 2;             // Of the last group: the goal and one start.
		const int groups = group_count();
		Button& last = button(Act::ChooseTool, groups - 1);
		if (!game.player.edits_official_missions) {
			if (game.edition.first_game) last.hidden = true;        // Doors and golden keys, for the story only.
			else last.offer_only(kForEveryone);
		}
		if (game.edition.first_game) {                              // It did not remember what was chosen.
			game.chosen_tools.fill(0);
			game.chosen_group = 0;
		}
		for (int g = 0; g < groups; ++g) button(Act::ChooseTool, g).choose(game.chosen_tools[static_cast<std::size_t>(g)]);
		choose_group(game.chosen_group);
	}
	void act(Act a, int index) override { if (a == Act::ChooseTool) choose_group(index); }
	bool mouse_down(const MouseState& m) override { use(m, true); return true; }
	void mouse_move(const MouseState& m) override
	{
		if (m.left || m.right) use(m, false);
		marked_ = game_.editor.cell_at(game_.world, in_world(m.position));
	}
	void tick() override
	{
		if (!game_.world.paused && game_.world.keys.any({ Key::Left, Key::Right, Key::Up, Key::Down })) marked_.reset();
	}
	void adjust(SceneOptions& o) const override
	{
		if (marked_) o.mark = EditorMark{ *marked_, game_.editor.tool().brush, game_.editor.unfinished() != kNobody };
	}

private:
	int group_count() const { return static_cast<int>(game_.editor.group_count()); }
	void choose_group(int group)
	{
		show_only(Act::ChooseTool, group, group_count());
		const int tool = button(Act::ChooseTool, group).choice();
		game_.chosen_group = group;
		game_.chosen_tools[static_cast<std::size_t>(group)] = tool;
		game_.editor.choose(group, tool);
	}
	// Where the mouse is in the view of the world; a wide picture shows more than the view.
	Point in_world(Point p)
	{
		const int shift = game_.world_shift(), extra = game_.picture_width() - kViewWidth;
		game_.editor.seen_from = -(extra / 2 - shift);
		game_.editor.seen_to = game_.editor.seen_from + game_.picture_width();
		return p + Point{ shift, 0 };
	}
	void use(const MouseState& m, bool first)
	{
		if (m.right) game_.editor.erase(game_.world, in_world(m.position));
		else game_.editor.use(game_.world, in_world(m.position), { .first = first, .control = m.control });
	}

	std::optional<Point> marked_;
};

} // namespace

// --- Lists

ListScreen::ListScreen(Game& game, ScreenId id, Point first_row, std::size_t width) : Screen(game, id), first_row_(first_row), width_(width) {}

void ListScreen::set_items(std::vector<std::string> items)
{
	items_ = std::move(items);
	chosen_ = 0;
	turn(0);
}

void ListScreen::turn(int first)
{
	const int count = static_cast<int>(items_.size());
	first_ = std::max(first, 0);
	button(Act::PageUp).hidden = first_ == 0;
	button(Act::PageDown).hidden = first_ + kRows >= count;
	for (int i = 0; i < kRows; ++i) {
		Button& b = button(Act::Choose, i);
		b.hidden = first_ + i >= count;
		if (!b.hidden) b.select(first_ + i == chosen_);
	}
}

void ListScreen::act(Act a, int index)
{
	if (a == Act::Choose) chosen_ = first_ + index;
	if (a == Act::Confirm && chosen_ < static_cast<int>(items_.size())) return confirm(chosen_);
	if (one_of(a, Act::Choose, Act::PageUp, Act::PageDown)) turn(first_ + (a == Act::PageDown ? kRows : a == Act::PageUp ? -kRows : 0));
}

void ListScreen::draw(Page& page) const
{
	for (int i = 0; i < kRows && first_ + i < static_cast<int>(items_.size()); ++i)
		page.text(first_row_ + Point{ 0, kRow * i }, shortened(items_[static_cast<std::size_t>(first_ + i)], width_), first_ + i == chosen_ ? TextStyle::Slim : TextStyle::White);
}

std::unique_ptr<Screen> make_screen(Game& game, ScreenId id)
{
	switch (id) {
		using enum ScreenId;
	case Title: return std::make_unique<TitleScreen>(game, id);
	case Intro1:
	case Intro2: return std::make_unique<IntroScreen>(game, id);
	case Players: return std::make_unique<PlayersScreen>(game, id);
	case PlayerName: return std::make_unique<PlayerNameScreen>(game, id);
	case ClearPlayer: return std::make_unique<ClearPlayerScreen>(game, id);
	case Settings:
	case SettingsInPlay: return std::make_unique<SettingsScreen>(game, id);
	case LoadGame:
	case LoadGameInPlay:
	case SaveGame: return std::make_unique<SavedGamesScreen>(game, id);
	case Play:
	case PlayTest: return std::make_unique<PlayScreen>(game, id);
	case Stop: return std::make_unique<StopScreen>(game, id);
	case Help: return std::make_unique<HelpScreen>(game, id);
	case Lost:
	case LostCustom:
	case LostNetwork:
	case Won:
	case WonCustom:
	case WonNetwork: return std::make_unique<EndScreen>(game, id);
	case MissionInfo: return std::make_unique<MissionInfoScreen>(game, id);
	case MissionName: return std::make_unique<MissionNameScreen>(game, id);
	case ClearMission: return std::make_unique<ClearMissionScreen>(game, id);
	case ScreenId::Music: return std::make_unique<MusicScreen>(game, id);
	case Background: return std::make_unique<BackgroundScreen>(game, id);
	case ExportMission: return std::make_unique<ExportScreen>(game, id);
	case ImportMission: return std::make_unique<ImportScreen>(game, id);
	case Build: return std::make_unique<BuildScreen>(game, id);
	case Connections:
	case Sessions:
	case NewSession:
	case Lobby: return make_network_screen(game, id);
	case PlayMovie:
	case WinMovie:
	case WinMovieCustom:
	case WinMovieNetwork: return std::make_unique<Screen>(game, id);
	case Goodbye: return std::make_unique<GoodbyeScreen>(game, id);
	}
	throw std::logic_error("no such screen");
}

} // namespace blupi
