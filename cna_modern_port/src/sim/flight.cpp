#include "sim/flight.h"

#include "sim/progress.h"

#include <cstdlib>

namespace blupi {
namespace {

struct Load {
	Cargo cargo;
	int sprite;
	std::optional<Sound> departure;
	int duration = 0;                   // 0: the longer the way, the longer it takes.
};

constexpr int kFirstAngel = 230, kLastAngel = 241;

constexpr Load kLoads[] = {
	{ Cargo::Life, 48, Sound::NewLife, 60 },
	{ Cargo::Egg, 21, Sound::Egg },
	{ Cargo::Treasure, 6, Sound::Treasure },
	{ Cargo::RedKey, 215, Sound::Treasure },
	{ Cargo::GreenKey, 222, Sound::Treasure },
	{ Cargo::BlueKey, 229, Sound::Treasure },
	{ Cargo::UsedRedKey, 214, {} },
	{ Cargo::UsedGreenKey, 221, {} },
	{ Cargo::UsedBlueKey, 228, {} },
	{ Cargo::Bomb, 0, Sound::TakeBomb },
	{ Cargo::Dynamite, 252, Sound::TakeBomb },
	{ Cargo::Ammo, 177, Sound::TakeAmmo },
	{ Cargo::Angel, kFirstAngel, {}, 100 },
	{ Cargo::Ghost, 40, {}, 70 },
};

const Load& load_of(Cargo c)
{
	return *std::ranges::find(kLoads, c, &Load::cargo);
}

void land(World& w)
{
	const Flight f = w.flight;
	w.flight.cargo = Cargo::None;
	w.flight.sprite = kNoSprite;
	Player& b = w.player;
	const auto key = [&](DoorKey k) { b.door_keys |= 1 << static_cast<int>(k); };
	switch (f.cargo) {
	case Cargo::Life: b.stand_in_control(); return;
	case Cargo::Egg: ++w.progress.lives; break;
	case Cargo::Treasure:
		++w.progress.treasures;
		open_treasure_doors(w);
		break;
	case Cargo::RedKey: key(DoorKey::Red); break;
	case Cargo::GreenKey: key(DoorKey::Green); break;
	case Cargo::BlueKey: key(DoorKey::Blue); break;
	case Cargo::Bomb: ++b.bombs; break;
	case Cargo::Dynamite: ++b.dynamite; break;
	case Cargo::Ammo: break;
	default: return;
	}
	w.play_at_view(Sound::Land, f.end);
}

} // namespace

Point Flight::position() const
{
	const int t = cargo == Cargo::Ghost ? std::max(time - kGhostDelay, 0) : time;
	if (duration == 0) return start;
	return { start.x + (end.x - start.x) * t / duration, start.y + (end.y - start.y) * t / duration };
}

void launch(World& w, Cargo cargo, Point start, Point end)
{
	if (w.flight.active()) {
		w.flight.time = w.flight.duration;
		step_flight(w);
	}
	const Load& load = load_of(cargo);
	const int distance = std::abs(end.x - start.x) + std::abs(end.y - start.y);
	w.flight = { cargo, load.sprite, Atlas::Element, 0, load.duration != 0 ? load.duration : distance / 10, start, end };
	std::optional<Sound> sound = load.departure;
	Point heard_at = start;
	if (cargo == Cargo::Life) {
		w.flight.atlas = w.player_atlas();
		--w.progress.lives;
		heard_at = end;
	} else if (cargo == Cargo::Bomb) {
		w.flight.atlas = Atlas::Button;
		w.flight.sprite = w.bomb_icon();
	} else if (cargo == Cargo::Treasure && w.progress.treasures == w.progress.total_treasures - 1) {
		sound = Sound::LastTreasure;
	}
	if (sound) w.play_at_view(*sound, heard_at);
}

Cargo cargo_with_sprite(int sprite)
{
	if (sprite == kNoSprite) return Cargo::None;
	if (sprite >= kFirstAngel && sprite <= kLastAngel) return Cargo::Angel;
	for (const Load& load : kLoads)
		if (load.sprite == sprite) return load.cargo;
	return Cargo::Bomb;                         // Its picture depends on the team.
}

void step_flight(World& w)
{
	Flight& f = w.flight;
	if (!f.active()) return;
	if (f.time < f.duration) {
		if (f.cargo == Cargo::Angel && w.time % 2 == 0 && ++f.sprite > kLastAngel) f.sprite = kFirstAngel;
	} else {
		land(w);
	}
	++f.time;
}

void trail_sparks(World& w)
{
	const Flight& f = w.flight;
	if (f.cargo != Cargo::Ghost) return;
	static constexpr int kSpeeds[] = { -8, -6, -4, 0, 4, 6, 8 };
	int speed = kSpeeds[w.random.between(0, 6)];
	int jitter = w.random.between(-10, 10);
	if (f.time <= Flight::kGhostDelay) {       // Still burning.
		speed /= 2;
		jitter *= 4;
	}
	const Point p = f.position() + w.camera.position;
	w.spawn(EntityKind::ExplosionSpark, { p.x - 34, p.y + jitter }, speed);
}

} // namespace blupi
