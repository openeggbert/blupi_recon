#include "game/game.h"

#include "files/mission_file.h"
#include "game/screen.h"
#include "net/play.h"
#include "render/pictures.h"
#include "sim/progress.h"

#include <algorithm>
#include <format>
#include <utility>

namespace blupi {
namespace {

using enum ScreenId;

constexpr int kDemos = 20;
constexpr int kTicksToDemo = 1000;                  // On the title screen.
constexpr int kTestMission = 999;                   // The file that keeps a mission while it is tried out.

// Screens that lie over a mission being played, or lead into a saved one.
constexpr bool over_play(ScreenId s) { return one_of(s, Stop, SettingsInPlay, Help, LoadGame, LoadGameInPlay, SaveGame); }
constexpr bool edits_mission(ScreenId s) { return one_of(s, Background, MissionName, ScreenId::Music); }

} // namespace

Game::Game(const Edition& e, Texts t, Storage& s, Connection& c)
	: world(e.data()), editor(e.first_game ? EditorData::sb1() : EditorData::sb2()), edition(e), texts(std::move(t)), storage(s), connection(c)
{
	if (!e.first_game) chosen_tools.back() = 1;     // The starting place.
	cheats_ = CheatListener(e.first_game);
	font_ = texts.with_own_letters(world.data.font);
	load_player(1);
	open(Title);
}

Game::~Game()
{
	save_player();
}

// --- Players

bool Game::load_player(int number)
{
	player_known_ = true;
	world.new_game();
	const PlayerProfile fresh;
	player.name = texts.fill(text_id::kPlayerName, number);
	player.mission = player.own_mission = player.network_mission = 1;
	player.lives = fresh.lives;
	player.doors = fresh.doors;                     // The settings stay as they are.
	const auto file = storage.read(Folder::User, file_name::player(number));
	const auto loaded = file ? blupi::load_player(*file, edition.first_game) : std::nullopt;
	if (!loaded) return false;
	player = *loaded;
	world.progress.doors = player.doors;
	editor.separate_starts = player.edits_official_missions;
	return true;
}

void Game::save_player()
{
	if (!player_known_) return;
	player.doors = world.progress.doors;
	storage.write(Folder::User, file_name::player(player_number), blupi::save_player(player, edition.first_game));
}

void Game::remove_player()
{
	player_known_ = false;
	storage.remove(Folder::User, file_name::player(player_number));
}

// --- Missions

int& Game::number_in_kind()
{
	switch (kind) {
	case MissionKind::Custom: return player.own_mission;
	case MissionKind::Network: return player.network_mission;
	default: return player.mission;
	}
}

int Game::mission_number() const
{
	switch (kind) {
	case MissionKind::Custom: return player.own_mission;
	case MissionKind::Network: return player.network_mission + world.data.rules.network_missions;
	default: return player.mission;
	}
}

std::string Game::own_mission_file() const
{
	return player.edits_official_missions ? file_name::mission(mission_number()) : file_name::own_mission(player_number, mission_number());
}

// Official missions that were changed lie in the user's folder.
std::optional<Bytes> Game::read_official(int number)
{
	const std::string name = file_name::mission(number);
	auto file = storage.read(Folder::User, name);
	return file ? file : storage.read(Folder::Game, name);
}

std::optional<Bytes> Game::read_own_mission()
{
	return player.edits_official_missions ? read_official(mission_number()) : storage.read(Folder::User, own_mission_file());
}

bool Game::load_official(int number)
{
	const auto file = read_official(number);
	return load_mission(world, file ? *file : Bytes{}, number);
}

bool Game::save_to(int slot)
{
	if (!storage.write(Folder::User, file_name::saved_game(player_number, slot), save_game(world))) return false;
	world.notify(texts[text_id::kGameSaved]);
	last_slot = slot;
	return true;
}

bool Game::load_from(int slot)
{
	const auto file = read_saved_game(slot);
	const auto summary = file ? read_summary(*file, world.data) : std::nullopt;
	if (!summary || !load_game(world, *file)) return false;
	if (summary->custom_mission) kind = MissionKind::Custom;
	else if (kind == MissionKind::Custom) kind = MissionKind::Story;
	number_in_kind() = summary->mission;
	last_slot = slot;
	return true;
}

// As the original did it: the world itself is shown for one picture, from
// where Blupi starts, and that picture lets its time pass.
void Game::make_map(World& w, bool from_start)
{
	const Camera camera = w.camera;
	const Stage stage = w.stage;
	const Atlas atlas = w.player.atlas;
	w.stage = Stage::Play;
	w.player.atlas = Atlas::Blupi;
	if (from_start) w.prepare_play(true);
	const Point size = kMapSeen;
	const Point last{ w.mission.size.x != 0 ? kMapPixels - size.x : kViewWidth - size.x, w.mission.size.y != 0 ? kMapPixels - size.y : kViewHeight - size.y };
	const Point centre = w.camera.target;
	w.camera.position = w.camera.target = { std::clamp(centre.x - size.x / 2, 0, last.x), std::clamp(centre.y - size.y / 2, 0, last.y) };
	w.begin_frame();

	auto picture = std::make_shared<MapPicture>();
	const SceneOptions options{ .text = [this](int id) { return texts[id]; }, .separate_starts = false, .mark = {}, .font = &font_ };
	const Placement place = Placement::of(w);
	draw_world(picture->scene, w, place, options);
	draw_status(picture->scene, w, place, options);
	picture->region = w.mission.region;
	map_ = std::move(picture);

	w.finish_frame();
	w.camera.position = camera.position;
	w.camera.target = camera.target;
	w.stage = stage;
	w.player.atlas = atlas;
}

// Everybody stands at the start of their colour.
void Game::make_lobby_map()
{
	World w = world;
	w.stage = Stage::Play;
	w.prepare_play(true);
	const int me = lobby.index_of(connection.my_id());
	w.net.active = true;
	for (std::size_t i = 0; i < lobby.players.size(); ++i) {
		const LobbyPlayer& p = lobby.players[i];
		if (!p.present) continue;
		const StartPlace& start = w.mission.starts[static_cast<std::size_t>(p.team)];
		const int sprite = start.facing == Facing::Left ? 4 : 0;
		if (static_cast<int>(i) == me) {
			w.net.team = p.team;
			w.player.position = start.position;
			w.player.facing = start.facing;
			w.player.sprite = sprite;
		} else {
			RemotePlayer& other = w.net.players[i];
			other.present = true;
			other.position = start.position;
			other.sprite = sprite;
			other.atlas = p.team == 0 ? Atlas::Blupi : static_cast<Atlas>(static_cast<int>(Atlas::Blupi2) + p.team - 1);
		}
	}
	w.camera.target = w.player.position;
	make_map(w, false);
}

// --- From screen to screen

void Game::open(ScreenId to)
{
	if (to == Goodbye && !edition.goodbye_screen) return quit();

	const ScreenId from = screen_id_;
	const bool resuming = to == Play && over_play(from);
	if (from == PlayTest && to == Build) {
		const auto kept = storage.read(Folder::User, file_name::own_mission(player_number, kTestMission));
		load_mission(world, kept ? *kept : Bytes{});
	}
	if (!demo_playing_ && (to != Play || from == Play) && !over_play(to)) music_.stop();
	tip_.reset();
	world.paused = false;
	if (kind == MissionKind::Network && to != Play && !over_play(to)) leave_network();

	if (to == Title) demo_tick_ = 0;
	if (to != Play) stop_recording();
	else if (const int first = world.data.rules.first_demo; !demo_playing_ && mission_number() >= first && mission_number() < first + kDemos) start_recording();
	if (to == Players || to == Play) save_player();
	if ((from == Build && to == ScreenId::MissionInfo) || edits_mission(from)) storage.write(Folder::User, own_mission_file(), save_mission(world));

	screen_id_ = to;
	if (to == Play && !resuming && kind != MissionKind::Custom) {
		if (!load_official(mission_number())) return edition.release == Release::June1998 ? quit() : open(Title);
		make_map(world, true);                      // Seen if the mission is lost and its page opened.
	}
	if (to == ScreenId::MissionInfo && kind == MissionKind::Custom) {
		const auto file = read_own_mission();
		mission_found = load_mission(world, file ? *file : Bytes{}, mission_number());
		if (mission_found) make_map(world, true);
	}
	if (to == PlayTest || (to == Play && !resuming)) adapt_doors(world, kind == MissionKind::Custom, mission_number());
	if (to == PlayTest) {
		storage.write(Folder::User, file_name::own_mission(player_number, kTestMission), save_mission(world));
		world.prepare_play(true);
	}
	if (to == Play && !resuming) {
		world.prepare_play(kind != MissionKind::Story);
		if (kind == MissionKind::Story) world.progress.lives = player.lives;
	}
	if (to == Build) world.prepare_build();

	if (screen_) left_.push_back(std::move(screen_));
	shown_.reset();
	screen_ = make_screen(*this, to);

	if (one_of(to, Play, PlayTest, ScreenId::Music) && !demo_playing_) {
		if (music_.track != 0) music_.adapt(player.music_volume);
		else if (world.mission.music > 0) music_.play(world.mission.music, player.music_volume);
	}
	if (shows_world()) world.change_stage(to == Play ? Stage::Play : to == PlayTest ? Stage::PlayTest : Stage::Build);
	else world.silence_engines();
}

void Game::run(const Command& c)
{
	if (const auto* to = std::get_if<ScreenId>(&c.what)) open(*to);
	else screen_->act(std::get<Act>(c.what), c.index);
}

// --- Time

void Game::tick()
{
	left_.clear();
	update();
	screen_->tick();
	if (!shows_world()) return;
	world.begin_frame();
	const bool first = !shown_.has_value();
	shown_.emplace(world);
	place_before_ = place_;
	place_ = Placement::of(*shown_);
	if (first) place_before_ = place_;
	// What took the place of something else did not come from where that was.
	for (int slot = 0; slot < EntityStore::size(); ++slot) {
		const auto at = static_cast<std::size_t>(slot);
		const EntityKind now = shown_->entities[slot].kind;
		if (now != kinds_before_[at]) place_before_.entities[at] = place_.entities[at];
		kinds_before_[at] = now;
	}
	shown_options_ = { .text = [this](int id) { return texts[id]; }, .separate_starts = editor.separate_starts, .mark = {}, .font = &font_ };
	screen_->adjust(shown_options_);
	world.finish_frame();
}

void Game::update()
{
	if (kind == MissionKind::Network) {
		const PlayTexts words{
			.left = [this](const std::string& name) { return texts.fill(text_id::kPlayerLeft, name); },
			.lost = [this](const std::string& name) { return texts.fill(text_id::kPlayerLost, name); },
			.died = [this](const std::string& name, int lives) {
				return lives == 0 ? texts.fill(text_id::kNoLifeLeft, name) : lives == 1 ? texts.fill(text_id::kOneLifeLeft, name) : texts.fill(text_id::kLivesLeft, name, lives);
			},
		};
		exchange_play(world, connection, lobby, words);
	}
	read_pad();
	switch (screen_id_) {
	case Play:
		step_world();
		after_play();
		break;
	case PlayTest:
	case Build:
		step_world();
		break;
	case Title:
		demo_step();
		break;
	case PlayMovie:
	case WinMovie:
	case WinMovieCustom:
	case WinMovieNetwork:
		if (movie_) break;
		movie_ = std::format("{}{:03}", screen_id_ == PlayMovie ? "play" : "win", mission_number());
		if (!player.movies || !start_movie || !start_movie(*movie_)) movie_finished();
		break;
	default:
		break;
	}
}

void Game::step_world()
{
	if (world.paused) return;
	for (int i = player.speed; i > 0; --i) {
		world.step();
		demo_step();
	}
	if (kind == MissionKind::Network) tell_news(world, connection);
}

void Game::after_play()
{
	const int outcome = world.progress.outcome;
	if (outcome == static_cast<int>(Outcome::Running)) return;
	const bool lost = outcome == static_cast<int>(Outcome::Lost);
	if (kind == MissionKind::Custom) return open(lost ? LostCustom : WinMovieCustom);
	if (kind == MissionKind::Network) return open(lost ? LostNetwork : WinMovieNetwork);

	player.lives = world.progress.lives;
	if (lost) {
		// Back to the hall of this world, or to the first one.
		const bool in_a_world = player.mission % 10 != 0 && player.mission != 99;
		player.mission = in_a_world ? player.mission / 10 * 10 : 1;
		open(Lost);
	} else if (outcome == static_cast<int>(Outcome::GameWon)) {
		open(WinMovie);
	} else {
		player.mission = outcome;
		open(Play);
	}
}

// --- Demos

bool Game::start_demo(int number)
{
	const auto file = storage.read(Folder::Game, file_name::demo(world.data.rules.first_demo + number));
	auto demo = file ? load_demo(*file) : std::nullopt;
	if (!demo) return false;
	kind = MissionKind::Custom;
	player.own_mission = world.data.rules.first_demo + number;
	if (!load_official(player.own_mission)) {
		stop_demo();
		return false;
	}
	if (!demo_playing_ && world.mission.music > 0) music_.play(world.mission.music, player.music_volume);
	recording_.reset();
	demo_ = std::move(*demo);
	demo_number_ = number;
	demo_next_ = 0;
	demo_tick_ = 0;
	demo_playing_ = true;
	set_keys({});
	open(Play);
	world.random = Random(1);
	world.time = 0;
	player.speed = 1;
	return true;
}

void Game::stop_demo()
{
	demo_playing_ = false;
	recording_.reset();
	demo_tick_ = 0;
	set_keys({});
	player.own_mission = 1;
	open(Title);
}

void Game::demo_step()
{
	if (screen_id_ == Title && demo_tick_ > kTicksToDemo) start_demo(0);
	if (demo_playing_) {
		while (demo_next_ < demo_.changes.size() && demo_.changes[demo_next_].tick <= demo_tick_) {
			set_keys(demo_.changes[demo_next_].keys);
			if (++demo_next_ < demo_.changes.size()) continue;
			if (!start_demo(demo_number_ + 1)) start_demo(0);
			return;
		}
	}
	++demo_tick_;
}

void Game::start_recording()
{
	recording_.emplace();
	demo_tick_ = 0;
	world.random = Random(1);
	world.time = 0;
	player.speed = 1;
}

void Game::stop_recording()
{
	if (demo_playing_) return;
	if (recording_) storage.write(Folder::User, file_name::demo(mission_number()), save_demo(*recording_));
	recording_.reset();
	demo_tick_ = 0;
}

void Game::record_keys()
{
	if (!recording_) return;
	recording_->changes.push_back({ demo_tick_, keys_ });
	if (recording_->changes.size() == DemoRecording::kMaxChanges) stop_recording();
}

// --- Keys, pads and mouse

void Game::set_keys(Keys k)
{
	keys_ = k;
	world.set_keys(k);
}

void Game::set_pads(std::vector<std::string> names)
{
	pads_ = std::move(names);
	if (input_device > static_cast<int>(pads_.size())) input_device = 0;
}

void Game::read_pad()
{
	if (input_device == 0 || demo_playing_) {
		world.played_with_pad = false;
		return;
	}
	if (!pad_) return;
	const GamePad& p = *pad_;
	const Mode mode = world.player.mode;
	const bool flying = mode == Mode::Helicopter, driving = one_of(mode, Mode::Jeep, Mode::Tank), skating = mode == Mode::Skateboard;
	Keys k;
	const auto only_jump = [&] { k = k.without({ Key::Down, Key::Up }); k.add(Key::Jump); };
	if (p.left) k = Key::Left;
	if (p.right) k.add(Key::Right);
	if (k.empty() && p.up) k = Key::Up;
	if ((k.empty() || !(flying || driving || skating)) && p.down) k.add(Key::Down);
	if (p.jump) only_jump();
	if (p.high_jump) {
		only_jump();
		if (!skating) k.add(Key::Up);
	}
	if (p.low) {
		if (skating) only_jump();
		else k.add(Key::Down);
		if (!flying && !skating) k.add(Key::Jump);
		k.remove(Key::Up);
	}
	if (p.fire) {
		k = k.without({ Key::Down, Key::Up });
		k.add(Key::Fire);
	}
	set_keys(k);
	world.played_with_pad = true;
}

void Game::key_down(KeyCode k)
{
	if (movie_) {
		cheats_.forget();
		if (one_of(k, KeyCode::Escape, KeyCode::Enter, KeyCode::Space)) movie_finished();
		return;
	}
	if (demo_playing_) return stop_demo();
	if (screen_->edit(k)) return;
	if (const auto letter = letter_of(k)) {
		bool used = false;
		if (const auto cheat = cheats_.letter(*letter, used)) cheat_typed(*cheat);
		if (used) return;
	} else {
		cheats_.forget();
	}
	if (screen_->key(k)) return;

	const ScreenLayout& layout = screen_->layout();
	const auto hold = [this](Key key) {
		Keys now = keys_;
		now.add(key);
		set_keys(now);
		record_keys();
	};
	switch (k) {
	case KeyCode::End: stop_recording(); break;
	case KeyCode::Escape: if (layout.escape) run(*layout.escape); break;
	case KeyCode::Enter: if (layout.enter) run(*layout.enter); break;
	case KeyCode::Pause:
		world.paused = !world.paused;
		if (kind == MissionKind::Network) connection.send(encode(PausePacket{ world.paused }), true);
		if (!in_play()) break;
		if (world.paused) music_.suspend();
		else music_.restart(player.music_volume);
		break;
	case KeyCode::Left: hold(Key::Left); break;
	case KeyCode::Right: hold(Key::Right); break;
	case KeyCode::Up: hold(Key::Up); break;
	case KeyCode::Down: hold(Key::Down); break;
	case KeyCode::Control: hold(Key::Jump); break;
	case KeyCode::Shift:
	case KeyCode::Space: hold(Key::Fire); break;
	case KeyCode::F1: if (screen_id_ == Play) open(Help); break;
	case KeyCode::F2: if (screen_id_ == Play) open(SettingsInPlay); break;
	case KeyCode::F3: if (screen_id_ == Play) open(SaveGame); break;
	case KeyCode::F4: if (screen_id_ == Play) open(LoadGameInPlay); break;
	case KeyCode::F5: player.speed = 1; break;
	case KeyCode::F6:
	case KeyCode::F7:
	case KeyCode::F8: player.speed = 2; break;
	default: break;
	}
}

void Game::key_up(KeyCode k)
{
	if (demo_playing_) return stop_demo();
	const auto let_go = [this](Key key) {
		Keys now = keys_;
		now.remove(key);
		set_keys(now);
		record_keys();
	};
	switch (k) {
	case KeyCode::Left: return let_go(Key::Left);
	case KeyCode::Right: return let_go(Key::Right);
	case KeyCode::Up: return let_go(Key::Up);
	case KeyCode::Down: return let_go(Key::Down);
	case KeyCode::Control: return let_go(Key::Jump);
	case KeyCode::Shift:
	case KeyCode::Space: return let_go(Key::Fire);
	default: return;
	}
}

void Game::type(char c) { screen_->type(c); }
bool Game::typing() const { return screen_->writes(); }

void Game::cheat_typed(const std::variant<GameCheat, Cheat>& c)
{
	bool on = false;
	if (const auto* in_world = std::get_if<Cheat>(&c)) {
		on = in_play();
		if (on) apply_cheat(world, *in_world);
	} else {
		const auto flip = [](bool& b) { return b = !b; };
		int& lives = in_play() ? world.progress.lives : player.lives;
		switch (std::get<GameCheat>(c)) {
		case GameCheat::OfficialMissions:
			if (edition.release != Release::Full) break;
			on = flip(player.edits_official_missions);
			editor.separate_starts = on;
			break;
		case GameCheat::AllDoors:
			on = flip(world.cheats.all_doors_open);
			adapt_doors(world, world.progress.custom_mission, world.progress.mission);
			break;
		case GameCheat::Invincible: on = flip(world.cheats.invincible); break;
		case GameCheat::MoreLives:
			// While playing the second game gives ten at once, the first one more.
			on = lives < 10 || (in_play() && !edition.first_game);
			if (on) lives = in_play() && !edition.first_game ? 10 : lives + 1;
			break;
		case GameCheat::FewerLives:
			on = lives > 0;
			if (on) --lives;
			break;
		case GameCheat::ShowSecrets: on = flip(world.cheats.show_secrets); break;
		case GameCheat::PackMoves: on = flip(world.net.pack_moves); break;
		case GameCheat::PlainMoves: on = flip(world.net.predict_moves); break;
		case GameCheat::NetworkLog: on = false; break;      // Wrote a log file for the makers.
		}
	}
	if (!in_play()) open(screen_id_);                       // It may look different now.
	play_sound(on ? Sound::Spring : Sound::Land, { kViewWidth / 2, kViewHeight / 2 });
}

void Game::update_tip(Point p)
{
	tip_.reset();
	if (in_play()) return;
	for (const Button& b : screen_->buttons()) {
		const int text = b.tip_at(p);
		if (text == 0) continue;
		if (b.locked) p.y -= 12;                // Two lines.
		const Point last{ kViewWidth - text_width(font(), texts[text]), kViewHeight - 14 };
		tip_ = { text, { std::min(p.x + 10, last.x), std::min(p.y + 20, last.y) }, b.locked };
		return;
	}
}

void Game::mouse_down(const MouseState& in_picture)
{
	const MouseState m = in_middle(in_picture);
	mouse_ = m;
	update_tip(m.position);
	for (Button& b : screen_->buttons()) {
		if (!b.press(m.position)) continue;
		play_sound(Sound::Click, m.position);
		return;
	}
	screen_->mouse_down(m);
}

void Game::mouse_move(const MouseState& in_picture)
{
	const MouseState m = in_middle(in_picture);
	mouse_ = m;
	if (demo_playing_) return;
	update_tip(m.position);
	for (Button& b : screen_->buttons())
		if (b.move(m.position)) return;
	screen_->mouse_move(m);
}

void Game::mouse_up(const MouseState& in_picture)
{
	const MouseState m = in_middle(in_picture);
	mouse_ = m;
	if (demo_playing_) return stop_demo();
	update_tip(m.position);
	for (Button& b : screen_->buttons())
		if (b.release(m.position)) commands_.push_back(b.command());
	screen_->mouse_up(m);
	for (const Command& c : std::exchange(commands_, {})) run(c);
}

// --- What to show and to play

std::string Game::cheats_in_words() const
{
	std::string s;
	const auto add = [&](bool on, const char* word) {
		if (!on) return;
		if (!s.empty()) s += " / ";
		s += word;
	};
	add(player.edits_official_missions, "xmission");
	add(world.cheats.all_doors_open, "opendoors");
	add(world.cheats.invincible, "megablupi");
	add(world.cheats.show_secrets, "showsecret");
	add(world.net.pack_moves, "netpacked");
	add(!world.net.predict_moves, "ynosmooth");
	return s;
}

// --- A wide picture

void Game::set_picture_width(int width)
{
	constexpr int kWidest = 854;            // 16 : 9. Farther out the world sleeps.
	picture_width_ = std::clamp(width, kViewWidth, kWidest);
}

int Game::margin(float camera_x) const
{
	const int extra = picture_width_ - kViewWidth;
	if (!shown_ || shown_->mission.size.x == 0) return extra / 2;       // A world of one screen stands in the middle.
	const int camera = std::clamp(static_cast<int>(camera_x), 0, kMapPixels - kViewWidth);      // Shaking may lead beside the map.
	const int left = std::clamp(camera - extra / 2, 0, kMapPixels - picture_width_);
	return camera - left;
}

int Game::world_shift() const { return shows_world() ? (picture_width_ - kViewWidth) / 2 - margin(place_.camera.x) : 0; }

MouseState Game::in_middle(MouseState m) const
{
	m.position.x -= (picture_width_ - kViewWidth) / 2;
	return m;
}

void Game::draw(DrawList& out, float part) const
{
	Page page(out, font(), texts);
	const int extra = picture_width_ - kViewWidth;
	std::size_t in_middle = 0;              // From here on everything keeps its place of the narrow picture.
	if (shows_world()) {
		if (!shown_) return;
		const bool between_ticks = part < 1 && !shown_->paused && !shown_->building();
		Placement place = between_ticks ? Placement::between(place_before_, place_, std::max(part, 0.0F)) : place_;
		if (shown_->mission.size.x == 0) {
			draw_world(out, *shown_, place, shown_options_);
			shift(out, 0, { extra / 2, 0 });
			if (extra > 0) {
				out.push_back(BarDraw{ { 0, 0, extra / 2, kViewHeight } });
				out.push_back(BarDraw{ { extra / 2 + kViewWidth, 0, picture_width_, kViewHeight } });
			}
		} else {
			place.camera.x -= static_cast<float>(margin(place.camera.x));
			place.width = picture_width_;
			draw_world(out, *shown_, place, shown_options_);
		}
		in_middle = out.size();
		draw_status(out, *shown_, place, shown_options_);
	} else {
		out.push_back(PictureDraw{ Atlas::Background, { 0, 0, kViewWidth, kViewHeight }, Point{} });
	}
	if (!one_of(screen_id_, Intro1, Intro2, Goodbye)) page.text({ 2, 2 }, cheats_in_words(), TextStyle::Little);
	for (const Label& l : screen_->layout().labels) {
		const TextStyle style = l.gold ? TextStyle::Gold : TextStyle::White;
		if (l.centred) page.centred(l.position, texts[l.text], style);
		else page.text(l.position, texts[l.text], style);
	}
	for (const Button& b : screen_->buttons()) b.draw(out);
	screen_->draw(page);
	if (tip_) page.text(tip_->position, texts[tip_->text]);
	if (tip_ && tip_->locked) page.text(tip_->position + Point{ 0, 14 }, texts[text_id::kNotInThisEdition], TextStyle::Gold);
	shift(out, in_middle, { extra / 2, 0 });
}

namespace {
std::string background_of(int region) { return std::format("decor{:03}", region); }
}

std::string MapPicture::background() const { return background_of(region); }

std::string Game::background() const
{
	const std::string& picture = screen_->layout().picture;
	return picture.empty() ? background_of((shown_ ? *shown_ : world).mission.region) : picture;
}

SoundEvents Game::take_sounds() { return std::exchange(world.sounds, {}); }

Cursor Game::cursor() const
{
	if (in_play() || movie_) return Cursor::Hidden;
	if (one_of(screen_id_, Build, Intro1, Intro2, Goodbye)) return Cursor::Hand;
	const bool on_button = std::ranges::any_of(screen_->buttons(), [&](const Button& b) { return b.contains(mouse_.position); });
	return on_button ? Cursor::Hand : Cursor::Arrow;
}

void Game::movie_finished()
{
	movie_.reset();
	switch (screen_id_) {
	case PlayMovie: return open(Play);
	case WinMovie: return open(Won);
	case WinMovieCustom: return open(WonCustom);
	case WinMovieNetwork: return open(WonNetwork);
	default: return;
	}
}

// --- Several players

void Game::start_network_mission()
{
	if (connection.is_host()) connection.send(encode(StartMessage{}), true);
	const LobbyPlayer* me = lobby.find(connection.my_id());
	world.net.team = me ? me->team : 0;
	for (std::size_t i = 0; i < lobby.players.size(); ++i) {
		world.net.players[i].present = lobby.players[i].present;        // Oneself included: alone is who is the last.
		world.net.players[i].team = lobby.players[i].team;
	}
	world.net.active = true;
	world.net.host = connection.is_host();
	kind = MissionKind::Network;
	player.network_mission = lobby.mission;
}

void Game::abandon_network_mission()
{
	connection.send(encode(AbandonPacket{}), true);
	leave_network();
}

void Game::leave_network()
{
	connection.leave();
	world.net.active = false;
	if (kind == MissionKind::Network) kind = MissionKind::Story;
}

} // namespace blupi
