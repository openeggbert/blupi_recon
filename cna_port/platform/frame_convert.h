// The port's frames (0xAARRGGBB, as port/common/platform/host.h presents them) to the bytes R, G, B, A of
// CNA's SurfaceFormat::Color, the one texture format every CNA renderer accepts (Bgr565 is refused by
// WEBGPU, FNA3D, HEADLESS and STUB, ColorBgraEXT by all but DIRECTX9). One pass the compiler vectorises;
// its cost is measured by cna_port/tests/bench_present.cpp (README, "Presentation cost").
#ifndef BLUPI_CNA_FRAME_CONVERT_H
#define BLUPI_CNA_FRAME_CONVERT_H

#include <cstddef>
#include <cstdint>

namespace blupi::cna
{
inline void ArgbToRgba(const uint32_t* src, uint8_t* dst, size_t count)
{
    uint32_t* out = reinterpret_cast<uint32_t*>(dst);
    for (size_t i = 0; i < count; i++)
    {
        const uint32_t p = src[i];
        out[i] = (p & 0xFF00FF00u) | ((p >> 16) & 0xFFu) | ((p & 0xFFu) << 16);   // little-endian RGBA bytes
    }
}
}  // namespace blupi::cna

#endif
