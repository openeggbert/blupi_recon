// Everything the simulation can be heard doing. The numbers are the numbers of
// the sound files (sound000.blp ...).
#pragma once

#include "core/geometry.h"

#include <vector>

namespace blupi {

enum class Sound {
	Click = 0, Jump = 1, JumpHigh = 2, Land = 3, HitCeiling = 4, Turn = 5, Vertigo = 6, Crouch = 7, Fall = 8, NewLife = 9,
	Explosion = 10, Treasure = 11, Egg = 12, GoalLocked = 13, GoalReached = 14,
	HelicopterStart = 15, HelicopterHigh = 16, HelicopterStop = 17, HelicopterLow = 18, LastTreasure = 19,
	StandUp = 20, LookUp = 21, JumpLow = 22, Splash = 23, Bubbles = 24, Surface = 25, Drown = 26, Error = 27,
	JeepStart = 28, JeepHigh = 29, JeepStop = 30, JeepLow = 31, Bye = 32, Door = 33, HangGrab = 34, HangJump = 35, Monkey = 36, Bored = 37,
	Push = 38, Pull = 39, Ouch = 40, Spring = 41, ShieldStart = 42, ShieldStop = 43, PowerStart = 44, PowerStop = 45,
	Phew = 46, Scared = 47, Shrug = 48, BombScare = 49, Lollipop = 50, Glue = 51, Fire = 52, FireEmpty = 53, TakeAmmo = 54,
	CloudStart = 55, CloudStop = 56, Drink = 57, Charge = 58, Electrocute = 59, TakeBomb = 60, PlaceBomb = 61,
	HideStart = 62, HideStop = 63, SmallSplash = 64, Mock = 65, InvertStart = 66, InvertStop = 67, HoverLand = 68, Lightning = 69,
	Crush = 70, Teleport = 71, BridgeCrack = 72, BridgeFall = 73, Angel = 74, Saw = 75, SwitchOff = 76, SwitchOn = 77,
	LandMetal = 78, HitMetal = 79, LandWood = 80, HitWood = 81, LandCave = 82, HitCave = 83, LandSlime = 84, HitSlime = 85,
	LandPlastic = 86, HitPlastic = 87, LandCheese = 88, HitCheese = 89, LandGrass = 90, HitGrass = 91, BombAwake = 92,
	FilmTrack = 98, Film = 99,       // Those of a film: in it, and in the file beside it.
};

struct SoundEvent {
	enum class Kind { Play, Loop, Stop, Move };
	Kind kind;
	Sound sound;
	Point position;        // In the view, for the stereo position and loudness.

	friend bool operator==(const SoundEvent&, const SoundEvent&) = default;
};

using SoundEvents = std::vector<SoundEvent>;

} // namespace blupi
