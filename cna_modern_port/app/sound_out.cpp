#include "sound_out.h"

#include "Microsoft/Xna/Framework/Audio/AudioChannels.hpp"

#include <algorithm>
#include <fstream>
#include <iostream>

namespace blupi::app {
namespace {

using namespace Microsoft::Xna::Framework::Audio;

// 23 ms at a time, three pieces ahead: it never runs dry between two pictures
// and nothing is heard later than a tick after it happened.
constexpr std::size_t kFrames = 1024;
constexpr int kAhead = 3;
constexpr int kSounds = 100;

} // namespace

SoundOut::SoundOut(Storage& storage, const std::filesystem::path& sound_font) : storage_(storage)
{
	for (int i = 0; i < kSounds; ++i) {
		const auto file = storage.read(Folder::Sounds, file_name::sound(i));
		const auto wave = file ? load_wave(*file) : std::nullopt;
		if (wave) mixer_.load(static_cast<Sound>(i), *wave);
	}
	if (!sound_font.empty()) {
		std::ifstream in(sound_font, std::ios::binary);
		const Bytes instruments(std::istreambuf_iterator<char>(in), {});
		if (!synth_.load_instruments(instruments)) std::cerr << "No instruments for the music in " << sound_font << '\n';
	}
	try {
		stream_ = std::make_unique<DynamicSoundEffectInstance>(kRate, AudioChannels::Stereo);
		feed();
		stream_->Play();
	} catch (const std::exception& e) {
		stream_.reset();
		std::cerr << "No sound: " << e.what() << '\n';
	}
}

SoundOut::~SoundOut()
{
	try {
		if (stream_) stream_->Stop();
	} catch (const std::exception&) {
	}
}

void SoundOut::play(const SoundEvents& sounds, int volume_setting)
{
	for (const SoundEvent& e : sounds) mixer_.handle(e, volume_setting);
}

void SoundOut::feed()
{
	if (!stream_) return;
	while (stream_->getPendingBufferCountProperty() < kAhead) {
		block_.assign(kFrames * 2, 0.0F);
		mixer_.mix(block_);
		synth_.mix(block_, kRate);
		for (float& sample : block_) sample = std::clamp(sample, -1.0F, 1.0F);
		stream_->SubmitFloatBufferEXT(block_);
	}
}

} // namespace blupi::app
