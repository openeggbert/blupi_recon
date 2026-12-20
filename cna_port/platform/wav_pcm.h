// PCM conversions the SDL3 host left to SDL (SDL_ConvertAudioSamples, SDL_LoadWAV_IO), for the CNA host:
// plain C++, no CNA or SDL. Used by audio_cna.cpp (the game's sound buffers) and track_cna.cpp (WAV
// CD-audio stand-ins). Unit-tested in cna_port/tests/test_wav_pcm.cpp.
#ifndef BLUPI_CNA_WAV_PCM_H
#define BLUPI_CNA_WAV_PCM_H

#include <cstddef>
#include <cstdint>
#include <vector>

namespace blupi::cna
{
// PCM frames (unsigned 8-bit or signed 16-bit little-endian; any channel count) to interleaved stereo
// float: mono is doubled, channels beyond two are dropped. U8: (s - 128) / 128; S16: s / 32768.
void PcmToStereoFloat(const uint8_t* pcm, size_t bytes, int bitsPerSample, int channels, std::vector<float>& out);

// Interleaved stereo float from inRate to outRate by linear interpolation (DirectSound's own mixing of
// the 1998 game resampled too; SDL3's resampler is band-limited, so the samples are not bit-identical
// to the SDL3 port's). Same rate: a copy.
void ResampleStereo(const std::vector<float>& in, int inRate, int outRate, std::vector<float>& out);

// A RIFF WAVE file with PCM (8, 16, 24 or 32 bit) or IEEE float (32 bit) samples to interleaved stereo
// float at its own rate. False for anything else.
bool DecodeWavStereo(const uint8_t* data, size_t size, std::vector<float>& out, int& rate);
}  // namespace blupi::cna

#endif
