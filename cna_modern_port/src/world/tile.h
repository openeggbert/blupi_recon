// The tiles the rules of the game know by name. All others are only picture
// and solidity (data/sb2/tiles.json).
#pragma once

namespace blupi::tile {

inline constexpr int kNone = -1;

inline constexpr int kLava = 68, kWater = 91, kWaterSurface = 92;
inline constexpr int kWindLeft = 110, kWindRight = 114, kWindUp = 118, kWindDown = 122, kLastWind = 125;
inline constexpr int kFanLeft = 126, kFanRight = 129, kFanUp = 132, kFanDown = 135, kLastFan = 137;
inline constexpr int kBar = 138, kBarAlone = 202;
inline constexpr int kFinalWorldPortal = 184, kTreasureRoomDoor = 183, kRegionDoor = 182;
inline constexpr int kSpring = 211;
inline constexpr int kInvisible = 214;          // Solid, but vehicles that fly pass through.
inline constexpr int kUnknownBlock = 215;
inline constexpr int kLightningSource = 304, kLightning = 305;
inline constexpr int kFirstSlidingLift = 311, kLastSlidingLift = 316;
inline constexpr int kCrusher = 317;
inline constexpr int kVanishingBlock = 324;
inline constexpr int kFirstTeleporter = 330, kLastTeleporter = 333;
inline constexpr int kRedDoor = 334, kBlueDoor = 336;
inline constexpr int kBridge = 364;
inline constexpr int kSlimeTrap = 373;
inline constexpr int kSaw = 378, kSawStopped = 379;
inline constexpr int kSwitchOff = 384, kSwitchOn = 385;
inline constexpr int kSlimeDrip = 404, kSlimeDripIdle = 410;
inline constexpr int kFirstTreasureDoor = 421;

constexpr bool within(int t, int first, int last) { return t >= first && t <= last; }
template <class... Tiles>
constexpr bool is_one_of(int t, Tiles... tiles) { return ((t == tiles) || ...); }

} // namespace blupi::tile
