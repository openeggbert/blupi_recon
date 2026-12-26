// The music of the game: its MIDI files played with the instruments of a
// SoundFont, into the same stream as the sounds.
#pragma once

#include "game/music.h"
#include "game/storage.h"

#include <memory>
#include <span>

namespace blupi {

class MusicSynth {
public:
	MusicSynth();
	~MusicSynth();

	bool load_instruments(std::span<const std::uint8_t> sound_font);
	bool has_instruments() const;

	// Starts, stops and tunes the music to what the game wants to be heard.
	void follow(const MusicState& wanted, Storage& storage);

	// Adds the music to `stereo`: left and right in turn, `rate` of each a second.
	void mix(std::span<float> stereo, int rate);

private:
	void start(std::span<const std::uint8_t> midi_file);
	void stop();

	struct Player;
	std::unique_ptr<Player> player_;
	int followed_starts_ = 0;
	bool playing_ = false;
	float level_ = 1;
};

} // namespace blupi
