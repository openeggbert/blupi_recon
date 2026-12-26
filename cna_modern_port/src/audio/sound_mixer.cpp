#include "audio/sound_mixer.h"

#include "game/sound_place.h"

namespace blupi {

void SoundMixer::load(Sound sound, const Wave& wave)
{
	const auto channels = static_cast<std::size_t>(wave.channels);
	const std::size_t frames = wave.samples.size() / 2 / channels;
	const auto sample = [&](std::size_t frame, std::size_t channel) {
		const std::size_t i = (frame * channels + channel % channels) * 2;
		return static_cast<float>(static_cast<std::int16_t>(wave.samples[i] | wave.samples[i + 1] << 8)) / 32768.0F;
	};
	Voice& v = voice(sound);
	v = {};
	if (frames == 0 || wave.rate <= 0) return;
	// To the rate of the stream, each sample on the line between its two neighbours.
	const auto count = static_cast<std::size_t>(static_cast<double>(frames) * rate_ / wave.rate);
	v.samples.reserve(count * 2);
	for (std::size_t i = 0; i < count; ++i) {
		const double place = static_cast<double>(i) * wave.rate / rate_;
		const auto before = static_cast<std::size_t>(place);
		const std::size_t after = before + 1 < frames ? before + 1 : before;
		const auto part = static_cast<float>(place - static_cast<double>(before));
		for (std::size_t channel = 0; channel < 2; ++channel) v.samples.push_back(sample(before, channel) + (sample(after, channel) - sample(before, channel)) * part);
	}
}

void SoundMixer::handle(const SoundEvent& e, int volume_setting)
{
	Voice& v = voice(e.sound);
	if (e.kind == SoundEvent::Kind::Stop) {
		if (volume_setting > 0) v.playing = false, v.at = 0;
		return;
	}
	const auto place = place_sound(e.position, volume_setting);
	if (!place) return;                     // Too far away: nothing changes, not even for a sound that plays.
	v.left = place->left();
	v.right = place->right();
	if (e.kind == SoundEvent::Kind::Move) return;
	if (!v.playing && v.at >= v.samples.size()) v.at = 0;
	v.playing = !v.samples.empty();
	v.looped = e.kind == SoundEvent::Kind::Loop;
}

void SoundMixer::play_film(const std::optional<Wave>& in_it, const std::optional<Wave>& beside_it, int volume_setting)
{
	const auto play = [&](Sound sound, const std::optional<Wave>& wave) {
		if (!wave) return;
		load(sound, *wave);
		handle({ SoundEvent::Kind::Play, sound, { kViewWidth / 2, kViewHeight / 2 } }, volume_setting);
	};
	stop_film();
	play(Sound::FilmTrack, in_it);
	play(Sound::Film, beside_it);
}

void SoundMixer::stop_film() { voice(Sound::FilmTrack) = voice(Sound::Film) = {}; }

void SoundMixer::silence()
{
	for (Voice& v : voices_) v.playing = false, v.at = 0;
}

void SoundMixer::mix(std::span<float> stereo)
{
	for (Voice& v : voices_) {
		if (!v.playing) continue;
		for (std::size_t i = 0; i + 1 < stereo.size(); i += 2) {
			if (v.at >= v.samples.size()) {
				if (!v.looped) break;
				v.at = 0;
			}
			stereo[i] += v.samples[v.at] * v.left;
			stereo[i + 1] += v.samples[v.at + 1] * v.right;
			v.at += 2;
		}
		if (v.at >= v.samples.size() && !v.looped) v.playing = false;
	}
}

} // namespace blupi
