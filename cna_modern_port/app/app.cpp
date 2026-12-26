#include "app.h"

#include "CNA/Input/Clipboard.hpp"
#include "Microsoft/Xna/Framework/GameWindow.hpp"

#include <cstdio>
#include <cstdlib>
#include "Microsoft/Xna/Framework/Graphics/PresentationParameters.hpp"
#include "Microsoft/Xna/Framework/Input/Mouse.hpp"
#include "Microsoft/Xna/Framework/Input/MouseCursor.hpp"

namespace blupi::app {
namespace {

using namespace Microsoft::Xna::Framework;

constexpr double kTick = 1.0 / kTicksPerSecond;
constexpr int kMostTicksAtOnce = 5;         // After a pause the game does not race to catch up.

} // namespace

App::App(const Options& options, Storage& storage, Connection& connection)
	: options_(options), storage_(storage), graphics_(this), game_(options.edition, Texts(options.edition.data().rules.folder, options.edition.texts), storage, connection)
{
	// The game has its own clock of 20 ticks a second; pictures come as often as the screen shows them.
	setIsFixedTimeStepProperty(false);
	setIsMouseVisibleProperty(true);
	graphics_.setPreferredBackBufferWidthProperty(options.window.x);
	graphics_.setPreferredBackBufferHeightProperty(options.window.y);
	graphics_.setSynchronizeWithVerticalRetraceProperty(true);
	graphics_.setIsFullScreenProperty(options.full_screen);
	if (options.edition.intro_screens) game_.open(ScreenId::Intro1);
}

App::~App() = default;

void App::Initialize()
{
	Game::Initialize();
	getWindowProperty().setTitleProperty(options_.edition.title);
	getWindowProperty().setAllowUserResizingProperty(true);
}

void App::LoadContent()
{
	Game::LoadContent();
	painter_.emplace(getGraphicsDeviceProperty(), storage_, game_.world.data);
	controls_.emplace(game_);
	sound_.emplace(storage_, options_.sound_font);
	game_.start_movie = [this](const std::string& name) {
		film_ = FilmShow::open(storage_, name);
		if (film_) sound_->play_film(*film_, game_.player.sound_volume);
		return film_.has_value();
	};
}

// The picture is as large as the window, whatever size the player gives it.
void App::follow_window()
{
	const Rectangle window = getWindowProperty().getClientBoundsProperty();
	if (window.Width <= 0 || window.Height <= 0) return;
	if (window.Width == graphics_.getPreferredBackBufferWidthProperty() && window.Height == graphics_.getPreferredBackBufferHeightProperty()) return;
	graphics_.setPreferredBackBufferWidthProperty(window.Width);
	graphics_.setPreferredBackBufferHeightProperty(window.Height);
	graphics_.ApplyChanges();
}

void App::show_cursor()
{
	const Cursor wanted = game_.cursor();
	if (wanted == cursor_) return;
	cursor_ = wanted;
	setIsMouseVisibleProperty(wanted != Cursor::Hidden);
	if (wanted == Cursor::Hand) Input::Mouse::SetCursor(Input::MouseCursor::getHandProperty());
	if (wanted == Cursor::Arrow) Input::Mouse::SetCursor(Input::MouseCursor::getArrowProperty());
}

// The name of the room at the server, for those who are to come there.
void App::show_room()
{
	if (!options_.room) return;
	const std::string room = options_.room();
	if (controls_->wants_room_copied() && !room.empty()) CNA::Input::Clipboard::SetTextEXT(room);
	if (room == room_) return;
	room_ = room;
	getWindowProperty().setTitleProperty(room.empty() ? options_.edition.title : options_.edition.title + " - " + room + " (F8)");
	if (room.empty()) return;
	std::printf("room %s\n", room.c_str());
	std::fflush(stdout);
}

// The game says which film is due, and is told when it is over; it ends it
// before that itself, when the player has seen enough.
void App::show_film(double seconds)
{
	if (!film_) return;
	film_->advance(seconds);
	if (game_.movie() && film_->over()) game_.movie_finished();
	if (!game_.movie()) film_.reset(), sound_->stop_film();
}

void App::Update(GameTime& time)
{
	follow_window();
	Game::Update(time);
	controls_->read(painter_->view(), game_.picture_width());
	if (controls_->wants_full_screen()) graphics_.ToggleFullScreen();
	if (controls_->wants_other_width()) options_.wide = !options_.wide;
	if (controls_->wants_other_motion()) options_.smooth = !options_.smooth;

	owed_ = std::min(owed_ + time.getElapsedGameTimeProperty().getTotalSecondsProperty(), kMostTicksAtOnce * kTick);
	for (; owed_ >= kTick; owed_ -= kTick) {
		game_.tick();
		sound_->play(game_.take_sounds(), game_.player.sound_volume);
	}
	sound_->play(game_.take_sounds(), game_.player.sound_volume);     // Clicks do not wait for a tick.
	show_film(time.getElapsedGameTimeProperty().getTotalSecondsProperty());
	sound_->follow(game_.music());
	sound_->feed();
	show_cursor();
	show_room();
	if (trace_ && game_.screen() != traced_) std::fprintf(stderr, "screen %d\n", static_cast<int>(traced_ = game_.screen()));
	if (game_.over()) Exit();
}

void App::Draw(const GameTime& time)
{
	const auto& screen = getGraphicsDeviceProperty().getPresentationParametersProperty();
	const int width = screen.getBackBufferWidthProperty(), height = screen.getBackBufferHeightProperty();
	game_.set_picture_width(options_.wide && height > 0 ? kViewHeight * width / height : kViewWidth);
	if (film_) painter_->draw(*film_, width, height);
	else painter_->draw(game_, width, height, options_.smooth ? static_cast<float>(owed_ / kTick) : 1.0F);
	Game::Draw(time);
}

} // namespace blupi::app
