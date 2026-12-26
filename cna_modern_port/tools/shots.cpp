// Plays the game without a window and writes pictures of it to files:
//   blupi_shots <installed game> <folder for the pictures> [script]
// $BLUPI_EDITION says which game it is, by the names of `blupi --edition`.
// The script is a line of words: tick N, key NAME, up NAME, click X Y, move X Y,
// type TEXT, shot NAME, width N, wave NAME. Without one it walks through some screens.
// After "wave" everything heard is kept and written to NAME.wav at the end;
// the music needs instruments: the file named by $BLUPI_SOUND_FONT.
#include "audio/music_synth.h"
#include "audio/sound_mixer.h"
#include "game/disk_storage.h"
#include "game/film_show.h"
#include "game/game.h"
#include "render/software.h"

#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>

using namespace blupi;

namespace {

const std::map<std::string, KeyCode> kKeys = {
	{ "enter", KeyCode::Enter }, { "escape", KeyCode::Escape }, { "left", KeyCode::Left }, { "right", KeyCode::Right }, { "up", KeyCode::Up }, { "down", KeyCode::Down },
	{ "jump", KeyCode::Control }, { "fire", KeyCode::Space }, { "pause", KeyCode::Pause }, { "f1", KeyCode::F1 }, { "f2", KeyCode::F2 }, { "f3", KeyCode::F3 }, { "f4", KeyCode::F4 },
};

const char* kTour =
	"tick 2 shot intro key enter key enter tick 2 shot title "
	"click 100 425 tick 2 shot players "
	"click 80 430 tick 30 shot play key right tick 25 key jump tick 6 shot jump up jump up right "
	"key escape tick 2 shot players_again "
	"click 165 430 tick 2 shot mission_info click 440 115 tick 2 shot build "
	"key escape tick 2 click 440 210 tick 2 shot background key escape tick 2 "
	"click 440 300 tick 2 shot music key escape tick 2 key escape tick 2 "
	"click 345 430 tick 2 shot settings";

} // namespace

int main(int argc, char** argv)
{
	if (argc < 3) {
		std::cerr << "blupi_shots <installed game> <folder for the pictures> [script]\n";
		return 2;
	}
	const std::filesystem::path out = argv[2];
	std::filesystem::create_directories(out);
	DiskStorage storage(argv[1], out / "user");
	if (!storage.has_game()) {
		std::cerr << "No installed game in " << argv[1] << '\n';
		return 1;
	}
	NoConnection connection;
	Edition edition = Edition::eggbert();
	if (const char* name = std::getenv("BLUPI_EDITION")) {
		const auto named = Edition::named(name);
		if (!named) return std::cerr << "No such edition: " << name << '\n', 2;
		edition = *named;
	}
	Game game(edition, Texts(edition.data().rules.folder, edition.texts), storage, connection);
	std::optional<FilmShow> film;
	if (edition.intro_screens) game.open(ScreenId::Intro1);
	PictureBook book(storage, game.world.data);
	std::shared_ptr<const MapPicture> drawn_map;
	Bitmap map;

	constexpr int kRate = 44100;
	SoundMixer mixer(kRate);
	MusicSynth synth;
	std::vector<float> heard;
	game.start_movie = [&](const std::string& name) {
		film = FilmShow::open(storage, name);
		if (film) mixer.play_film(film->own_sound(), film->sound_beside(), game.player.sound_volume);
		return film.has_value();
	};
	std::string wave_name;
	const auto show_film = [&] {
		if (film) film->advance(1.0 / kTicksPerSecond);
		if (film && film->over()) game.movie_finished();
		if (film && !game.movie()) film.reset(), mixer.stop_film();
	};
	const auto listen = [&] {
		for (const SoundEvent& e : game.take_sounds()) mixer.handle(e, game.player.sound_volume);
		if (wave_name.empty()) return;
		synth.follow(game.music(), storage);
		const std::size_t from = heard.size();
		heard.resize(from + static_cast<std::size_t>(kRate / kTicksPerSecond) * 2);
		const std::span<float> tick(heard.data() + from, heard.size() - from);
		mixer.mix(tick);
		synth.mix(tick, kRate);
	};

	std::istringstream script(argc > 3 ? argv[3] : kTour);
	std::string word;
	MouseState mouse;
	while (script >> word) {
		if (word == "tick") {
			int n = 0;
			script >> n;
			for (int i = 0; i < n; ++i) {
				game.tick();
				show_film();
				listen();
			}
		} else if (word == "key" || word == "up") {
			std::string name;
			script >> name;
			const auto key = kKeys.find(name);
			if (key == kKeys.end()) std::cerr << "no key " << name << '\n';
			else if (word == "key") game.key_down(key->second);
			else game.key_up(key->second);
		} else if (word == "click" || word == "move") {
			script >> mouse.position.x >> mouse.position.y;
			game.mouse_move(mouse);
			if (word == "click") {
				mouse.left = true;
				game.mouse_down(mouse);
				mouse.left = false;
				game.mouse_up(mouse);
			}
		} else if (word == "type") {
			std::string text;
			script >> text;
			for (const char c : text) game.type(c);
		} else if (word == "width") {
			int width = 0;
			script >> width;
			game.set_picture_width(width);
		} else if (word == "wave") {
			script >> wave_name;
			for (int i = 0; i < 100; ++i)
				if (const auto file = storage.read(Folder::Sounds, file_name::sound(i)))
					if (const auto wave = load_wave(*file)) mixer.load(static_cast<Sound>(i), *wave);
			if (const char* font = std::getenv("BLUPI_SOUND_FONT")) {
				std::ifstream in(font, std::ios::binary);
				const Bytes instruments(std::istreambuf_iterator<char>(in), {});
				if (!synth.load_instruments(instruments)) std::cerr << "no instruments in " << font << '\n';
			}
		} else if (word == "shot") {
			std::string name;
			script >> name;
			book.choose_colours(game.true_backgrounds, game.true_scenery);
			if (game.map() && game.map_shared() != drawn_map) {
				drawn_map = game.map_shared();
				map = render_map(drawn_map->scene, drawn_map->background(), book);
			}
			DrawList list;
			game.draw(list);
			Bitmap picture = Bitmap::filled(game.picture_width(), kViewHeight, 0, 0, 0, 255);
			if (film) render_stretched(picture, film->picture(), kFilmPlace);
			else render(picture, { &list, game.background(), game.map() ? &map : nullptr }, book);
			const Bytes file = save_bitmap(picture);
			std::ofstream(out / (name + ".bmp"), std::ios::binary).write(reinterpret_cast<const char*>(file.data()), static_cast<std::streamsize>(file.size()));
			std::cout << name << ": " << list.size() << " draws, screen " << static_cast<int>(game.screen()) << ", music " << game.music().track << (game.music().playing ? " playing" : " silent") << " at " << game.music().volume << ", mission music " << game.world.mission.music << '\n';
		}
	}
	if (!wave_name.empty()) {
		float loudest = 0;
		for (const float sample : heard) loudest = std::max(loudest, std::abs(sample));
		const Bytes file = save_wave(heard, kRate);
		std::ofstream(out / (wave_name + ".wav"), std::ios::binary).write(reinterpret_cast<const char*>(file.data()), static_cast<std::streamsize>(file.size()));
		std::cout << wave_name << ": " << heard.size() / 2 / kRate << " s, loudest " << loudest << '\n';
	}
	return 0;
}
