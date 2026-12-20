// CNA port derivative of port/common/platform/audio.cpp (the SDL3 port's software mixer).
//
// The voices, their DirectSound semantics (Play keeps the position, a finished buffer replays from the
// start, Stop keeps the position, volume and pan in hundredths of a decibel) and the mix (voices, then
// the music synthesizer, clamped) are the SDL3 port's, verbatim. What changed:
// - the buffers are converted to stereo float at 44100 Hz by wav_pcm.h (SDL_ConvertAudioSamples before);
// - the mix is not pulled by an SDL audio stream callback but pushed into one CNA
//   DynamicSoundEffectInstance (XNA 4.0 API; float buffers through the CNAEXT SubmitFloatBufferEXT) from
//   the game thread, a few buffers ahead (AudioPump, called on every CNA frame).
#include "platform/audio.h"
#include "platform/host.h"
#include "platform/music.h"

#include "cna_audio.h"
#include "wav_pcm.h"

#include "Microsoft/Xna/Framework/Audio/AudioChannels.hpp"
#include "Microsoft/Xna/Framework/Audio/DynamicSoundEffectInstance.hpp"

#include <climits>
#include <cmath>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

namespace blupi::audio
{
namespace
{
constexpr int k_rate = 44100;
// 1024 frames (23 ms) per buffer, three queued: CNA dispatches buffer completion once per frame, and the
// launcher pumps a frame at least every few milliseconds (host_cna.cpp), so the queue never runs dry.
constexpr int k_chunkFrames = 1024;
constexpr int k_queued = 3;

struct Voice
{
    bool used = false;
    std::vector<float> frames;  // interleaved stereo at k_rate
    size_t pos = 0;             // frame index
    bool playing = false;
    bool loop = false;
    float gainL = 1.0f, gainR = 1.0f;
    int volume = 0, pan = 0;
};

std::mutex g_lock;
std::vector<Voice> g_voices;
std::unique_ptr<Microsoft::Xna::Framework::Audio::DynamicSoundEffectInstance> g_output;
std::vector<float> g_mix;

void update_gains(Voice& v)
{
    float g = std::pow(10.0f, (float)v.volume / 2000.0f);
    float left = g, right = g;
    if (v.pan < 0) right *= std::pow(10.0f, (float)v.pan / 2000.0f);
    if (v.pan > 0) left *= std::pow(10.0f, (float)-v.pan / 2000.0f);
    v.gainL = left;
    v.gainR = right;
}

// The SDL3 port's feed(), without the SDL stream: `frames` stereo frames into g_mix.
void mix(int frames)
{
    g_mix.assign((size_t)frames * 2, 0.0f);
    {
        std::lock_guard<std::mutex> guard(g_lock);
        for (Voice& v : g_voices)
        {
            if (!v.used || !v.playing) continue;
            size_t total = v.frames.size() / 2;
            for (int i = 0; i < frames; i++)
            {
                if (v.pos >= total)
                {
                    if (!v.loop || total == 0) { v.playing = false; break; }
                    v.pos = 0;
                }
                g_mix[i * 2 + 0] += v.frames[v.pos * 2 + 0] * v.gainL;
                g_mix[i * 2 + 1] += v.frames[v.pos * 2 + 1] * v.gainR;
                v.pos++;
            }
            if (v.pos >= total)
            {
                if (v.loop && total != 0) v.pos = 0;
                else v.playing = false;
            }
        }
    }
    blupi::music::render_mix(g_mix.data(), frames, k_rate);
    for (float& s : g_mix) s = s > 1.0f ? 1.0f : (s < -1.0f ? -1.0f : s);
}

Voice* voice(int id)
{
    if (id < 0 || id >= (int)g_voices.size() || !g_voices[id].used) return nullptr;
    return &g_voices[id];
}
}  // namespace

bool init(bool enableDevice)
{
    if (!enableDevice) return true;
    try
    {
        using Microsoft::Xna::Framework::Audio::AudioChannels;
        using Microsoft::Xna::Framework::Audio::DynamicSoundEffectInstance;
        g_output = std::make_unique<DynamicSoundEffectInstance>(k_rate, AudioChannels::Stereo);
        blupi::cna::AudioPump();
        g_output->Play();
    }
    catch (const std::exception& e)
    {
        g_output.reset();
        blupi::host::log_info((std::string("Audio disabled: ") + e.what()).c_str());
        return false;
    }
    return true;
}

void shutdown()
{
    if (g_output)
    {
        try
        {
            g_output->Stop();
        }
        catch (...)
        {
        }
        g_output.reset();
    }
    std::lock_guard<std::mutex> guard(g_lock);
    g_voices.clear();
}

int create_buffer(const uint8_t* pcm, size_t bytes, int frequency, int bitsPerSample, int channels)
{
    // The historical secondary buffers are mono/stereo 8/16-bit PCM (as the SDL3 port checks them).
    if (!pcm || bytes == 0 || bytes > INT_MAX ||
        (bitsPerSample != 8 && bitsPerSample != 16) ||
        (channels != 1 && channels != 2) || frequency < 100 || frequency > 100000 ||
        bytes % (channels * (bitsPerSample / 8)) != 0) return -1;
    std::vector<float> stereo, resampled;
    blupi::cna::PcmToStereoFloat(pcm, bytes, bitsPerSample, channels, stereo);
    blupi::cna::ResampleStereo(stereo, frequency, k_rate, resampled);
    if (resampled.empty()) return -1;

    std::lock_guard<std::mutex> guard(g_lock);
    int id = 0;
    while (id < (int)g_voices.size() && g_voices[id].used) id++;
    if (id == (int)g_voices.size()) g_voices.emplace_back();
    Voice& v = g_voices[id];
    v = Voice{};
    v.used = true;
    v.frames = std::move(resampled);
    return id;
}

void destroy_buffer(int id)
{
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id)) *v = Voice{};
}

void play(int id, bool loop)
{
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id))
    {
        if (!v->playing && v->pos >= v->frames.size() / 2) v->pos = 0;  // a finished buffer replays from the start
        v->playing = true;
        v->loop = loop;
    }
}

void stop(int id)
{
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id)) v->playing = false;
}

void rewind(int id)
{
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id)) v->pos = 0;
}

void set_volume(int id, int hundredthsDb)
{
    if (hundredthsDb < -10000 || hundredthsDb > 0) return;
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id)) { v->volume = hundredthsDb; update_gains(*v); }
}

void set_pan(int id, int hundredthsDb)
{
    if (hundredthsDb < -10000 || hundredthsDb > 10000) return;
    std::lock_guard<std::mutex> guard(g_lock);
    if (Voice* v = voice(id)) { v->pan = hundredthsDb; update_gains(*v); }
}

bool is_playing(int id)
{
    std::lock_guard<std::mutex> guard(g_lock);
    Voice* v = voice(id);
    return v != nullptr && v->playing;
}
}  // namespace blupi::audio

namespace blupi::cna
{
void AudioPump()
{
    using namespace blupi::audio;
    if (!g_output) return;
    static std::vector<float> buffer;
    while (g_output->getPendingBufferCountProperty() < k_queued)
    {
        mix(k_chunkFrames);
        buffer.assign(g_mix.begin(), g_mix.end());
        g_output->SubmitFloatBufferEXT(buffer);
    }
}

// Tests (cna_port/tests): the mix the output would get, without an output.
void AudioMixForTest(float* out, int frames)
{
    using namespace blupi::audio;
    mix(frames);
    for (int i = 0; i < frames * 2; i++) out[i] = g_mix[(size_t)i];
}
}  // namespace blupi::cna
