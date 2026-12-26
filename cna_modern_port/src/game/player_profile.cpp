#include "game/player_profile.h"

#include <algorithm>

namespace blupi {

namespace { constexpr std::size_t kNameSize = 100; }

int PlayerProfile::open_doors() const { return static_cast<int>(std::ranges::count(doors, 0)); }

std::optional<PlayerProfile> load_player(std::span<const std::uint8_t> file, bool first_game)
{
	try {
		PlayerProfile p;
		BinaryReader in(file);
		in.skip(4 + 18);                        // The version, always 1.0.
		p.name = in.text(kNameSize);
		p.mission = in.i16();
		p.speed = in.i16();
		p.movies = in.i16() != 0;
		p.info_button = in.i16() != 0;
		p.sound_volume = in.i16();
		p.music_volume = in.i16();
		p.edits_official_missions = in.i16() != 0;
		p.own_mission = in.i16();
		in.skip(2);
		p.network_mission = in.i16();
		in.skip(184);
		p.lives = in.i16();
		if (first_game) {
			// A hundred doors, two bytes each.
			for (std::size_t i = 0; i < p.doors.size() / 2; ++i) p.doors[i] = static_cast<std::uint8_t>(in.i16());
		} else {
			for (std::uint8_t& d : p.doors) d = in.u8();
		}
		return p;
	} catch (const std::runtime_error&) {
		return std::nullopt;
	}
}

Bytes save_player(const PlayerProfile& p, bool first_game)
{
	BinaryWriter out;
	out.i16(1);
	out.i16(0);
	out.zeros(18);
	out.text(p.name, kNameSize);
	out.i16(p.mission);
	out.i16(p.speed);
	out.i16(p.movies);
	out.i16(p.info_button);
	out.i16(p.sound_volume);
	out.i16(p.music_volume);
	out.i16(p.edits_official_missions);
	out.i16(p.own_mission);
	out.i16(0);
	out.i16(p.network_mission);
	out.zeros(184);
	out.i16(p.lives);
	if (first_game) {
		for (std::size_t i = 0; i < p.doors.size() / 2; ++i) out.i16(p.doors[i]);
	} else {
		for (std::uint8_t d : p.doors) out.u8(d);
	}
	return out.take();
}

} // namespace blupi
