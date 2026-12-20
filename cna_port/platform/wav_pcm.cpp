// See wav_pcm.h.
#include "wav_pcm.h"

#include <cmath>
#include <cstring>

namespace blupi::cna
{
namespace
{
uint32_t Read32(const uint8_t* p) { return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24); }
uint16_t Read16(const uint8_t* p) { return (uint16_t)(p[0] | (p[1] << 8)); }

// One sample of a WAV data chunk as float.
float Sample(const uint8_t* p, int bits, bool isFloat)
{
    if (isFloat)
    {
        float f;
        uint32_t u = Read32(p);
        std::memcpy(&f, &u, sizeof f);
        return f;
    }
    switch (bits)
    {
    case 8: return ((int)p[0] - 128) / 128.0f;
    case 16: return (int16_t)Read16(p) / 32768.0f;
    case 24:
    {
        int32_t v = (int32_t)((uint32_t)p[0] << 8 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 24) >> 8;
        return v / 8388608.0f;
    }
    default: return (int32_t)Read32(p) / 2147483648.0f;
    }
}
}  // namespace

void PcmToStereoFloat(const uint8_t* pcm, size_t bytes, int bitsPerSample, int channels, std::vector<float>& out)
{
    out.clear();
    if (pcm == nullptr || channels < 1 || (bitsPerSample != 8 && bitsPerSample != 16)) return;
    const size_t sampleBytes = (size_t)bitsPerSample / 8;
    const size_t frameBytes = sampleBytes * (size_t)channels;
    const size_t frames = bytes / frameBytes;
    out.resize(frames * 2);
    for (size_t i = 0; i < frames; i++)
    {
        const uint8_t* f = pcm + i * frameBytes;
        const float left = Sample(f, bitsPerSample, false);
        const float right = channels > 1 ? Sample(f + sampleBytes, bitsPerSample, false) : left;
        out[i * 2] = left;
        out[i * 2 + 1] = right;
    }
}

void ResampleStereo(const std::vector<float>& in, int inRate, int outRate, std::vector<float>& out)
{
    out.clear();
    const size_t inFrames = in.size() / 2;
    if (inFrames == 0 || inRate <= 0 || outRate <= 0) return;
    if (inRate == outRate)
    {
        out = in;
        return;
    }
    const size_t outFrames = (size_t)(((unsigned long long)inFrames * (unsigned)outRate + (unsigned)inRate - 1) / (unsigned)inRate);
    out.resize(outFrames * 2);
    const double step = (double)inRate / (double)outRate;
    for (size_t i = 0; i < outFrames; i++)
    {
        const double at = (double)i * step;
        size_t a = (size_t)at;
        if (a >= inFrames) a = inFrames - 1;
        const size_t b = a + 1 < inFrames ? a + 1 : a;
        const float t = (float)(at - (double)a);
        out[i * 2] = in[a * 2] + (in[b * 2] - in[a * 2]) * t;
        out[i * 2 + 1] = in[a * 2 + 1] + (in[b * 2 + 1] - in[a * 2 + 1]) * t;
    }
}

bool DecodeWavStereo(const uint8_t* data, size_t size, std::vector<float>& out, int& rate)
{
    out.clear();
    rate = 0;
    if (data == nullptr || size < 12 || std::memcmp(data, "RIFF", 4) != 0 || std::memcmp(data + 8, "WAVE", 4) != 0)
        return false;
    int format = 0, channels = 0, bits = 0;
    uint32_t frequency = 0;
    const uint8_t* samples = nullptr;
    size_t sampleBytes = 0;
    size_t at = 12;
    while (at + 8 <= size)
    {
        const uint8_t* chunk = data + at;
        const uint32_t length = Read32(chunk + 4);
        const size_t body = at + 8;
        const size_t available = size - body < length ? size - body : length;
        if (std::memcmp(chunk, "fmt ", 4) == 0 && available >= 16)
        {
            format = Read16(data + body);
            channels = Read16(data + body + 2);
            frequency = Read32(data + body + 4);
            bits = Read16(data + body + 14);
            if (format == 0xFFFE && available >= 26) format = Read16(data + body + 24);   // WAVE_FORMAT_EXTENSIBLE
        }
        else if (std::memcmp(chunk, "data", 4) == 0)
        {
            samples = data + body;
            sampleBytes = available;
        }
        at = body + length + (length & 1);
    }
    const bool isFloat = format == 3 && bits == 32;
    const bool isPcm = format == 1 && (bits == 8 || bits == 16 || bits == 24 || bits == 32);
    if ((!isFloat && !isPcm) || channels < 1 || frequency == 0 || frequency > 400000 || samples == nullptr) return false;
    const size_t bytesPerSample = (size_t)bits / 8;
    const size_t frameBytes = bytesPerSample * (size_t)channels;
    const size_t frames = sampleBytes / frameBytes;
    out.resize(frames * 2);
    for (size_t i = 0; i < frames; i++)
    {
        const uint8_t* f = samples + i * frameBytes;
        const float left = Sample(f, bits, isFloat);
        const float right = channels > 1 ? Sample(f + bytesPerSample, bits, isFloat) : left;
        out[i * 2] = left;
        out[i * 2 + 1] = right;
    }
    rate = (int)frequency;
    return true;
}
}  // namespace blupi::cna
