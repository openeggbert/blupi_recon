// platform/wav_pcm.h: the PCM conversions the CNA host does itself (SDL did them in the SDL3 port).
#include "wav_pcm.h"

#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>

using namespace blupi::cna;

static int g_failures = 0;
#define CHECK(c) do { if (!(c)) { std::printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); g_failures++; } } while (0)

static bool near(float a, float b) { return std::fabs(a - b) < 1e-5f; }

static std::vector<uint8_t> wav(int format, int channels, int rate, int bits, const std::vector<uint8_t>& data)
{
    std::vector<uint8_t> w;
    auto u32 = [&](uint32_t v) { for (int i = 0; i < 4; i++) w.push_back((uint8_t)(v >> (8 * i))); };
    auto u16 = [&](uint16_t v) { w.push_back((uint8_t)v); w.push_back((uint8_t)(v >> 8)); };
    w.insert(w.end(), {'R', 'I', 'F', 'F'});
    u32(36 + (uint32_t)data.size());
    w.insert(w.end(), {'W', 'A', 'V', 'E', 'f', 'm', 't', ' '});
    u32(16);
    u16((uint16_t)format);
    u16((uint16_t)channels);
    u32((uint32_t)rate);
    u32((uint32_t)(rate * channels * bits / 8));
    u16((uint16_t)(channels * bits / 8));
    u16((uint16_t)bits);
    w.insert(w.end(), {'d', 'a', 't', 'a'});
    u32((uint32_t)data.size());
    w.insert(w.end(), data.begin(), data.end());
    return w;
}

int main()
{
    // U8 mono: centred at 128, doubled to both channels.
    {
        const uint8_t pcm[] = {128, 255, 0};
        std::vector<float> out;
        PcmToStereoFloat(pcm, sizeof pcm, 8, 1, out);
        CHECK(out.size() == 6);
        CHECK(near(out[0], 0.0f) && near(out[1], 0.0f));
        CHECK(near(out[2], 127.0f / 128.0f) && near(out[3], 127.0f / 128.0f));
        CHECK(near(out[4], -1.0f));
    }
    // S16 stereo, little-endian.
    {
        const uint8_t pcm[] = {0x00, 0x80, 0xFF, 0x7F};   // -32768, 32767
        std::vector<float> out;
        PcmToStereoFloat(pcm, sizeof pcm, 16, 2, out);
        CHECK(out.size() == 2);
        CHECK(near(out[0], -1.0f) && near(out[1], 32767.0f / 32768.0f));
    }
    // 22050 -> 44100: twice the frames, the originals kept, the midpoints between them.
    {
        std::vector<float> in = {0.0f, 0.0f, 1.0f, -1.0f, 0.5f, 0.5f};
        std::vector<float> out;
        ResampleStereo(in, 22050, 44100, out);
        CHECK(out.size() == 12);
        CHECK(near(out[0], 0.0f) && near(out[2], 0.5f) && near(out[3], -0.5f) && near(out[4], 1.0f));
        ResampleStereo(in, 44100, 44100, out);
        CHECK(out == in);
    }
    // WAV files: PCM 16 stereo, float mono, 24 bit; ADPCM and garbage refused.
    {
        std::vector<float> out;
        int rate = 0;
        CHECK(DecodeWavStereo(wav(1, 2, 22050, 16, {0x00, 0x40, 0x00, 0xC0}).data(), 48, out, rate));
        CHECK(rate == 22050 && out.size() == 2 && near(out[0], 0.5f) && near(out[1], -0.5f));
        float f = 0.25f;
        std::vector<uint8_t> fb(4);
        std::memcpy(fb.data(), &f, 4);
        std::vector<uint8_t> file = wav(3, 1, 48000, 32, fb);
        CHECK(DecodeWavStereo(file.data(), file.size(), out, rate));
        CHECK(rate == 48000 && out.size() == 2 && near(out[0], 0.25f) && near(out[1], 0.25f));
        file = wav(1, 1, 8000, 24, {0x00, 0x00, 0x80});
        CHECK(DecodeWavStereo(file.data(), file.size(), out, rate) && near(out[0], -1.0f));
        file = wav(2, 1, 8000, 4, {0x00, 0x00});
        CHECK(!DecodeWavStereo(file.data(), file.size(), out, rate));
        const uint8_t junk[] = "not a wave file at all";
        CHECK(!DecodeWavStereo(junk, sizeof junk, out, rate));
    }
    std::printf("%s\n", g_failures ? "FAILED" : "wav_pcm: all checks passed");
    return g_failures ? 1 : 0;
}
