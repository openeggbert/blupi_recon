// Which picture Blupi shows now.
#include "player/step.h"

#include <algorithm>
#include <span>

namespace blupi {
namespace {

struct Swap { Action what, shown; };

// The same thing looks different in every vehicle.
std::span<const Swap> swaps_of(Mode m)
{
	using enum Action;
	static constexpr Swap kHelicopter[] = { { Stand, HelicopterIdle }, { Walk, HelicopterFly }, { Turn, HelicopterTurn }, { Advance, HelicopterIdle }, { Recede, HelicopterIdle } };
	static constexpr Swap kHovercraft[] = { { Stand, HoverIdle }, { Walk, HoverDrive }, { Turn, HoverTurn }, { Advance, HoverIdle }, { Recede, HoverIdle } };
	static constexpr Swap kJeep[] = { { Stand, JeepIdle }, { Walk, JeepDrive }, { Advance, JeepDrive }, { Turn, JeepTurn } };
	static constexpr Swap kTank[] = { { Stand, TankIdle }, { Walk, TankDrive }, { Advance, TankDrive }, { Turn, TankTurn } };
	static constexpr Swap kSkateboard[] = {
		{ Stand, SkateIdle }, { Walk, SkateRide }, { Advance, SkateRide }, { Turn, SkateTurn }, { AirTurn, SkateTurn }, { Jump, SkateJump }, { Air, SkateAir },
	};
	static constexpr Swap kSwimming[] = { { Stand, SwimIdle }, { Walk, Swim }, { Turn, SwimTurn } };
	static constexpr Swap kSurfacing[] = { { Stand, SurfaceIdle }, { Walk, SurfaceSwim }, { Turn, SurfaceTurn } };
	static constexpr Swap kHanging[] = { { Stand, HangIdle }, { Walk, HangMove }, { Turn, HangTurn }, { Jump, HangClimb } };
	static constexpr Swap kCrushed[] = { { Stand, CrushedIdle }, { Walk, CrushedWalk }, { Turn, CrushedWalk } };
	switch (m) {
	case Mode::Helicopter: return kHelicopter;
	case Mode::Hovercraft: return kHovercraft;
	case Mode::Jeep: return kJeep;
	case Mode::Tank: return kTank;
	case Mode::Skateboard: return kSkateboard;
	case Mode::Swimming: return kSwimming;
	case Mode::Surfacing: return kSurfacing;
	case Mode::Hanging: return kHanging;
	case Mode::Crushed: return kCrushed;
	default: return {};
	}
}

Action shown_action(const Player& b, const Rules& rules)
{
	if (b.mode == Mode::Balloon) return Action::Balloon;
	Action a = b.action;
	if (b.in_wind && !flies(b.mode)) {
		if (a == Action::Stand) a = Action::Vertigo;
		if (a == Action::Walk) a = Action::Push;
	}
	const auto swaps = swaps_of(b.mode);
	// In the first game a turn in the air looked the same on a skateboard.
	const bool as_it_is = !rules.second_game && b.mode == Mode::Skateboard && a == Action::AirTurn;
	if (const auto s = std::ranges::find(swaps, a, &Swap::what); s != swaps.end() && !as_it_is) a = s->shown;
	if (b.mode == Mode::Swimming && b.velocity.x == 0) {
		if (a == Action::SwimIdle) a = Action::SurfaceIdle;
		if (a == Action::Swim) a = Action::SurfaceSwim;
	}
	return a;
}

// Waiting for the player to do something.
bool is_bored_at(int time)
{
	static constexpr int kTimes[] = { 125, 129, 135, 139, 215, 219, 225, 229, 235, 239, 245, 249, 255, 259, 265, 269 };
	return std::ranges::contains(kTimes, time % 330);
}

bool plays_monkey_at(int time)
{
	const int t = time % 328;
	return t == 118 || t == 230 || t == 278;
}

} // namespace

void PlayerStep::choose_picture()
{
	const Action a = shown_action(b, w.data.rules);
	if (a == Action::Stand && is_bored_at(b.action_time)) w.play(Sound::Bored, b.position);
	if (a == Action::HangIdle && plays_monkey_at(b.action_time)) w.play(Sound::Monkey, b.position);
	if (one_of(a, Action::SurfaceIdle, Action::SurfaceSwim) && b.action_time % 12 == 0 && b.mode == Mode::Surfacing) paddle();

	const ActionClip* clip = w.data.action(static_cast<int>(a));
	constexpr int kTurning = 2;
	int sprite = clip != nullptr ? clip->frame(b.action_time) : kTurning;

	constexpr int kFirstOwnElectrocuted = 266;  // Before it he is a bare skeleton among the elements.
	const bool among_elements = one_of(a, Action::BlownUp, Action::DeadAngel, Action::DeadLava, Action::Glued)
		|| (a == Action::Electrocuted && sprite < kFirstOwnElectrocuted);
	b.atlas = among_elements ? Atlas::Element : Atlas::Blupi;

	const bool left = b.faces_left() != b.inverted;
	if (left && !among_elements) {
		if (a == Action::HangIdle) {
			// Playing monkey is not symmetrical.
			if (sprite == 144) sprite = 158;
			if (sprite == 143) sprite = 145;
			if (sprite == 151) sprite = 146;
		}
		if (sprite >= 0 && sprite < static_cast<int>(w.data.mirror.size())) sprite = w.data.mirror[static_cast<std::size_t>(sprite)];
	}
	if (left && among_elements && sprite >= 168 && sprite <= 171) sprite += 4;
	b.sprite = sprite;
	++b.action_time;
}

} // namespace blupi
