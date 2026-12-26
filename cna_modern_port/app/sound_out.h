// What the game lets be heard, through one stream of CNA.
#pragma once

#include "audio/music_synth.h"
#include "audio/sound_mixer.h"
#include "game/film_show.h"
#include "game/game.h"

#include "Microsoft/Xna/Framework/Audio/DynamicSoundEffectInstance.hpp"

#include <filesystem>
#include <memory>

namespace blupi::app {

class SoundOut {
public:
	SoundOut(Storage& storage, const std::filesystem::path& sound_font);
	~SoundOut();

	void play(const SoundEvents& sounds, int volume_setting);
	void follow(const MusicState& music) { synth_.follow(music, storage_); }
	void play_film(const FilmShow& film, int volume_setting) { mixer_.play_film(film.own_sound(), film.sound_beside(), volume_setting); }
	void stop_film() { mixer_.stop_film(); }
	void feed();                            // Call often: keeps the stream filled.
	bool has_music() const { return synth_.has_instruments(); }

private:
	static constexpr int kRate = 44100;
	Storage& storage_;
	SoundMixer mixer_{ kRate };
	MusicSynth synth_;
	std::unique_ptr<Microsoft::Xna::Framework::Audio::DynamicSoundEffectInstance> stream_;
	std::vector<float> block_;
};

} // namespace blupi::app
