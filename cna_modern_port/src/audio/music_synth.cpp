#include "audio/music_synth.h"

#include "game/sound_place.h"
#include "tinysoundfont/tml.h"
#include "tinysoundfont/tsf.h"

#include <array>

namespace blupi {
namespace {

constexpr int kDrumChannel = 9;
// How loud the instruments are before the game's own setting. The original
// played through whatever synthesizer Windows had; this keeps the loudest
// piece below the limit with the GeneralUser GS instruments.
constexpr float kGainDecibels = -6;

} // namespace

struct MusicSynth::Player {
	tsf* font = nullptr;
	tml_message* song = nullptr;
	const tml_message* next = nullptr;
	double time = 0;                        // In milliseconds.
	unsigned length = 0;
	int rate = 0;

	~Player()
	{
		if (song) tml_free(song);
		if (font) tsf_close(font);
	}
	void rewind()
	{
		tsf_reset(font);
		for (int channel = 0; channel < 16; ++channel) tsf_channel_set_presetnumber(font, channel, 0, channel == kDrumChannel);
		next = song;
		time = 0;
	}
	void obey(const tml_message& m)
	{
		switch (m.type) {
		case TML_PROGRAM_CHANGE: tsf_channel_set_presetnumber(font, m.channel, m.program, m.channel == kDrumChannel); break;
		case TML_NOTE_ON: tsf_channel_note_on(font, m.channel, m.key, static_cast<float>(m.velocity) / 127.0F); break;
		case TML_NOTE_OFF: tsf_channel_note_off(font, m.channel, m.key); break;
		case TML_PITCH_BEND: tsf_channel_set_pitchwheel(font, m.channel, m.pitch_bend); break;
		case TML_CONTROL_CHANGE: tsf_channel_midi_control(font, m.channel, m.control, m.control_value); break;
		default: break;
		}
	}
};

MusicSynth::MusicSynth() : player_(std::make_unique<Player>()) {}
MusicSynth::~MusicSynth() = default;

bool MusicSynth::load_instruments(std::span<const std::uint8_t> sound_font)
{
	if (player_->font) tsf_close(player_->font);
	player_->font = tsf_load_memory(sound_font.data(), static_cast<int>(sound_font.size()));
	player_->rate = 0;
	return has_instruments();
}

bool MusicSynth::has_instruments() const { return player_->font != nullptr; }

void MusicSynth::start(std::span<const std::uint8_t> midi_file)
{
	stop();
	if (!has_instruments()) return;
	player_->song = tml_load_memory(midi_file.data(), static_cast<int>(midi_file.size()));
	if (!player_->song) return;
	tml_get_info(player_->song, nullptr, nullptr, nullptr, nullptr, &player_->length);
	player_->rewind();
	playing_ = true;
}

void MusicSynth::stop()
{
	playing_ = false;
	if (player_->song) tml_free(player_->song);
	player_->song = nullptr;
	player_->next = nullptr;
	if (has_instruments()) tsf_reset(player_->font);
}

void MusicSynth::follow(const MusicState& wanted, Storage& storage)
{
	if (!wanted.playing || wanted.track == 0) {
		if (playing_) stop();
		followed_starts_ = wanted.starts;
		return;
	}
	level_ = music_level(wanted.volume);
	if (wanted.starts == followed_starts_ && playing_) return;
	followed_starts_ = wanted.starts;
	if (const auto file = storage.read(Folder::Sounds, file_name::music(wanted.track))) start(*file);
}

void MusicSynth::mix(std::span<float> stereo, int rate)
{
	Player& p = *player_;
	if (!p.font || (!playing_ && tsf_active_voice_count(p.font) == 0)) return;
	if (rate != p.rate) {
		tsf_set_output(p.font, TSF_STEREO_INTERLEAVED, rate, kGainDecibels);
		p.rate = rate;
	}
	constexpr std::size_t kBlock = 64;      // Frames between two looks at the notes.
	std::array<float, kBlock * 2> block{};
	for (std::size_t done = 0; done < stereo.size() / 2; done += kBlock) {
		const std::size_t frames = std::min(kBlock, stereo.size() / 2 - done);
		if (playing_) {
			p.time += static_cast<double>(frames) * 1000.0 / rate;
			for (; p.next && p.time >= p.next->time; p.next = p.next->next) p.obey(*p.next);
			if (!p.next && p.time >= p.length) p.rewind();        // At its end the piece starts again.
		}
		tsf_render_float(p.font, block.data(), static_cast<int>(frames), 0);
		for (std::size_t i = 0; i < frames * 2; ++i) stereo[done * 2 + i] += block[i] * level_;
	}
}

} // namespace blupi
