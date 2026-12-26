// The sounds of the game mixed into one stereo stream. It behaves as the
// sound card of the original did: every sound has one voice; a sound that is
// asked for again while it plays goes on, one that had ended starts anew.
#pragma once

#include "core/sound.h"
#include "files/wave.h"

#include <array>
#include <span>
#include <vector>

namespace blupi {

class SoundMixer {
public:
	explicit SoundMixer(int rate) : rate_(rate) {}

	void load(Sound sound, const Wave& wave);
	bool has(Sound sound) const { return !voice(sound).samples.empty(); }

	// `volume_setting`: 0 to 20, as the player chose.
	void handle(const SoundEvent& e, int volume_setting);
	void silence();
	void play_film(const std::optional<Wave>& in_it, const std::optional<Wave>& beside_it, int volume_setting);
	void stop_film();

	// Adds what is heard now to `stereo`: left and right in turn.
	void mix(std::span<float> stereo);

private:
	static constexpr std::size_t kVoices = 100;
	struct Voice {
		std::vector<float> samples;         // Left and right in turn, at the rate of the stream.
		std::size_t at = 0;
		bool playing = false, looped = false;
		float left = 1, right = 1;
	};
	Voice& voice(Sound s) { return voices_[static_cast<std::size_t>(s) % kVoices]; }
	const Voice& voice(Sound s) const { return voices_[static_cast<std::size_t>(s) % kVoices]; }

	int rate_;
	std::array<Voice, kVoices> voices_;
};

} // namespace blupi
