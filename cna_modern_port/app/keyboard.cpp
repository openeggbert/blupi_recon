#include "keyboard.h"

#include "core/windows_1252.h"

#include "Microsoft/Xna/Framework/Input/ButtonState.hpp"
#include "Microsoft/Xna/Framework/Input/GamePad.hpp"
#include "Microsoft/Xna/Framework/Input/Keyboard.hpp"
#include "Microsoft/Xna/Framework/Input/Mouse.hpp"
#include "Microsoft/Xna/Framework/Input/TextInputEXT.hpp"
#include "Microsoft/Xna/Framework/PlayerIndex.hpp"

#include <cstdio>
#include <cstdlib>
#include <format>

namespace blupi::app {
namespace {

using namespace Microsoft::Xna::Framework;
using namespace Microsoft::Xna::Framework::Input;
using std::chrono::milliseconds;

using XnaKey = Microsoft::Xna::Framework::Input::Keys;
struct KeyOf { XnaKey key; KeyCode code; };
constexpr KeyOf kKeys[] = {
	{ XnaKey::Back, KeyCode::Backspace }, { XnaKey::Enter, KeyCode::Enter }, { XnaKey::Pause, KeyCode::Pause }, { XnaKey::Escape, KeyCode::Escape }, { XnaKey::Space, KeyCode::Space },
	{ XnaKey::End, KeyCode::End }, { XnaKey::Home, KeyCode::Home }, { XnaKey::Left, KeyCode::Left }, { XnaKey::Up, KeyCode::Up }, { XnaKey::Right, KeyCode::Right }, { XnaKey::Down, KeyCode::Down },
	{ XnaKey::Delete, KeyCode::Delete }, { XnaKey::LeftShift, KeyCode::Shift }, { XnaKey::RightShift, KeyCode::Shift }, { XnaKey::LeftControl, KeyCode::Control }, { XnaKey::RightControl, KeyCode::Control },
	{ XnaKey::F1, KeyCode::F1 }, { XnaKey::F2, KeyCode::F2 }, { XnaKey::F3, KeyCode::F3 }, { XnaKey::F4, KeyCode::F4 }, { XnaKey::F5, KeyCode::F5 }, { XnaKey::F6, KeyCode::F6 }, { XnaKey::F7, KeyCode::F7 }, { XnaKey::F8, KeyCode::F8 },
};
constexpr int kLetters = 26, kPads = 4;
constexpr milliseconds kRepeatAfter{ 400 }, kRepeatEvery{ 40 };

std::size_t index_of(KeyCode k) { return static_cast<std::size_t>(k); }
bool pressed(ButtonState s) { return s == ButtonState::Pressed; }

} // namespace

Controls::Controls(Game& game) : game_(game)
{
	typed_ = TextInputEXT::TextInput.Add([this](char16_t c) {
		if (const char letter = to_windows_1252(static_cast<char32_t>(c)); letter != 0) game_.type(letter);
	});
	TextInputEXT::StartTextInput();
}

Controls::~Controls()
{
	TextInputEXT::TextInput.Remove(typed_);
}

void Controls::read(const Rectangle& view, int picture_width)
{
	read_pads();
	read_keys();
	read_mouse(view, picture_width);
}

void Controls::read_keys()
{
	const KeyboardState keyboard = Keyboard::GetState();
	std::array<bool, 64> now{};
	for (const KeyOf& k : kKeys)
		if (keyboard.IsKeyDown(k.key)) now[index_of(k.code)] = true;
	for (int i = 0; i < kLetters; ++i)
		if (keyboard.IsKeyDown(static_cast<XnaKey>(static_cast<int>(XnaKey::A) + i))) now[index_of(KeyCode::A) + static_cast<std::size_t>(i)] = true;

	const auto time = std::chrono::steady_clock::now();
	for (std::size_t i = 1; i < now.size(); ++i) {
		const auto code = static_cast<KeyCode>(i);
		if (now[i] && !held_[i]) {
			if (trace_) std::fprintf(stderr, "key %zu down\n", i);
			game_.key_down(code);
			repeated_ = code;
			next_repeat_ = time + kRepeatAfter;
		} else if (!now[i] && held_[i]) {
			game_.key_up(code);
			if (repeated_ == code) repeated_ = KeyCode::Other;
		}
	}
	held_ = now;
	if (repeated_ != KeyCode::Other && game_.typing() && time >= next_repeat_) {
		game_.key_down(repeated_);
		next_repeat_ = time + kRepeatEvery;
	}

	// Not keys of the game: the whole screen, a wide picture, smooth motion.
	constexpr XnaKey kWishes[] = { XnaKey::F11, XnaKey::F10, XnaKey::F9, XnaKey::F8 };
	for (std::size_t i = 0; i < wishes_.size(); ++i) {
		const bool down = keyboard.IsKeyDown(kWishes[i]);
		if (down && !wish_keys_[i]) wishes_[i] = true;
		wish_keys_[i] = down;
	}
}

void Controls::read_mouse(const Rectangle& view, int picture_width)
{
	if (view.Width <= 0 || view.Height <= 0) return;
	const Input::MouseState state = Mouse::GetState();
	blupi::MouseState now;
	now.position = { (state.getXProperty() - view.X) * picture_width / view.Width, (state.getYProperty() - view.Y) * kViewHeight / view.Height };
	now.left = pressed(state.getLeftButtonProperty());
	now.right = pressed(state.getRightButtonProperty());
	now.control = held_[index_of(KeyCode::Control)];

	if (trace_ && (now.position != mouse_.position || now.left != mouse_.left)) std::fprintf(stderr, "mouse %d,%d (%d,%d) left %d view %d,%d %dx%d\n", now.position.x, now.position.y, state.getXProperty(), state.getYProperty(), now.left, view.X, view.Y, view.Width, view.Height);
	if (first_mouse_ || now.position != mouse_.position) game_.mouse_move(now);
	if (now.left != mouse_.left || now.right != mouse_.right) {
		const bool down = (now.left && !mouse_.left) || (now.right && !mouse_.right);
		if (down) game_.mouse_down(now);
		else game_.mouse_up(now);
	}
	mouse_ = now;
	first_mouse_ = false;
}

void Controls::read_pads()
{
	std::vector<std::string> names;
	std::optional<GamePad> chosen;
	for (int i = 0; i < kPads; ++i) {
		const GamePadState state = Input::GamePad::GetState(static_cast<PlayerIndex>(i));
		if (!state.getIsConnectedProperty()) break;
		names.push_back(std::format("Game pad {}", i + 1));
		if (game_.input_device != i + 1) continue;
		constexpr float kHalfWay = 0.5F;
		const Vector2& stick = state.getThumbSticksProperty().getLeftProperty();
		const GamePadDPad& cross = state.getDPadProperty();
		const GamePadButtons& buttons = state.getButtonsProperty();
		chosen = blupi::GamePad{
			.left = stick.X < -kHalfWay || pressed(cross.getLeftProperty()), .right = stick.X > kHalfWay || pressed(cross.getRightProperty()),
			.up = stick.Y > kHalfWay || pressed(cross.getUpProperty()), .down = stick.Y < -kHalfWay || pressed(cross.getDownProperty()),
			.jump = pressed(buttons.getAProperty()), .high_jump = pressed(buttons.getBProperty()),
			.low = pressed(buttons.getXProperty()), .fire = pressed(buttons.getYProperty()),
		};
	}
	if (names != game_.pads()) game_.set_pads(std::move(names));
	game_.set_pad(chosen);
}

} // namespace blupi::app
