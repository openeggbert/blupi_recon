#include "game/cheat_words.h"

#include <algorithm>
#include <span>

namespace blupi {
namespace {

// The first letters are all different.
constexpr CheatWord kWords[] = {
	{ "XNJTTJPO", GameCheat::OfficialMissions },    // "xmission", its letters moved on by one after the first.
	{ "OPENDOORS", GameCheat::AllDoors },
	{ "CLEANALL", Cheat::KillEnemies },
	{ "MEGABLUPI", GameCheat::Invincible },
	{ "LAYEGG", GameCheat::MoreLives },
	{ "KILLEGG", GameCheat::FewerLives },
	{ "FUNSKATE", Cheat::Skateboard },
	{ "GIVECOPTER", Cheat::Helicopter },
	{ "JEEPDRIVE", Cheat::Jeep },
	{ "ALLTREASURE", Cheat::AllTreasures },
	{ "ENDGOAL", Cheat::GoToGoal },
	{ "SHOWSECRET", GameCheat::ShowSecrets },
	{ "ROUNDSHIELD", Cheat::Shield },
	{ "QUICKLOLLIPOP", Cheat::Lollipop },
	{ "TENBOMBS", Cheat::Bombs },
	{ "BIRDLIME", Cheat::GlueAmmo },
	{ "DRIVETANK", Cheat::Tank },
	{ "POWERCHARGE", Cheat::Charge },
	{ "HIDEDRINK", Cheat::Invisibility },
	{ "NETPACKED", GameCheat::PackMoves },
	{ "ZNETDEBUG", GameCheat::NetworkLog },
	{ "YNOSMOOTH", GameCheat::PlainMoves },
	{ "IOVERCRAFT", Cheat::Hovercraft },
	{ "UDYNAMITE", Cheat::Dynamite },
	{ "WELLKEYS", Cheat::DoorKeys },
};

} // namespace

std::optional<std::variant<GameCheat, Cheat>> CheatListener::letter(char c, bool& used)
{
	used = false;
	if (!word_) {
		constexpr std::size_t kNewInTheSecondGame = 3;
		const auto known = std::span(kWords).first(std::size(kWords) - (first_game_ ? kNewInTheSecondGame : 0));
		const auto it = std::ranges::find(known, c, [](const CheatWord& w) { return w.typed.front(); });
		if (it == known.end()) return std::nullopt;
		word_ = &*it;
		typed_ = 0;
	}
	if (word_->typed[typed_] != c) {
		forget();
		return std::nullopt;
	}
	used = true;
	if (++typed_ < word_->typed.size()) return std::nullopt;
	const auto cheat = word_->cheat;
	forget();
	return cheat;
}

} // namespace blupi
