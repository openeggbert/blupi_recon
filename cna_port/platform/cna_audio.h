// The CNA host's audio output (audio_cna.cpp) as the rest of the host sees it.
#ifndef BLUPI_CNA_AUDIO_H
#define BLUPI_CNA_AUDIO_H

namespace blupi::cna
{
// Keeps CNA's audio output a few buffers ahead of the mix; called on every CNA frame.
void AudioPump();
// Tests: mixes `frames` stereo frames into `out`, as the output would get them.
void AudioMixForTest(float* out, int frames);
}  // namespace blupi::cna

#endif
