// The game in a window of CNA.
#pragma once

#include "keyboard.h"
#include "painter.h"
#include "sound_out.h"

#include "Microsoft/Xna/Framework/Game.hpp"
#include "Microsoft/Xna/Framework/GameTime.hpp"
#include "Microsoft/Xna/Framework/GraphicsDeviceManager.hpp"

#include <cstdlib>
#include <filesystem>
#include <functional>
#include <optional>

namespace blupi::app {

struct Options {
	Edition edition = Edition::eggbert();
	std::filesystem::path sound_font;
	Point window{ 2 * kViewWidth, 2 * kViewHeight };
	bool full_screen = false;
	bool wide = false;                      // Show more of the world in a wide window.
	bool smooth = false;                    // Motion between the 20 ticks a second.
	std::function<std::string()> room;      // Of a server, where the others can come; empty: in none.
};

class App final : public Microsoft::Xna::Framework::Game {
public:
	App(const Options& options, Storage& storage, Connection& connection);
	~App() override;

protected:
	void Initialize() override;
	void LoadContent() override;
	void Update(Microsoft::Xna::Framework::GameTime& time) override;
	void Draw(const Microsoft::Xna::Framework::GameTime& time) override;

private:
	void follow_window();
	void show_cursor();
	void show_room();
	void show_film(double seconds);
	Microsoft::Xna::Framework::Rectangle view_for_mouse() const;

	Options options_;
	Storage& storage_;
	Microsoft::Xna::Framework::GraphicsDeviceManager graphics_;
	blupi::Game game_;
	std::optional<Painter> painter_;
	std::optional<Controls> controls_;
	std::optional<SoundOut> sound_;
	std::optional<FilmShow> film_;
	double owed_ = 0;                       // Seconds of the game not yet played.
	Cursor cursor_ = Cursor::Arrow;
	std::string room_;
	const bool trace_ = std::getenv("BLUPI_TRACE") != nullptr;      // Says on the error output what happens.
	ScreenId traced_ = ScreenId::Goodbye;
};

} // namespace blupi::app
