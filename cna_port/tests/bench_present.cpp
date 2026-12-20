// The frame conversion's cost (README, "Presentation cost"): 0xAARRGGBB to RGBA bytes, at the sizes the
// port presents -- the faithful view, the widest wide view, and both with 2x and 4x images.
#include "../platform/frame_convert.h"

#include <chrono>
#include <cstdio>
#include <vector>

int main()
{
    struct Size { const char* name; int w, h; } sizes[] = {
        {"640x480 (faithful)", 640, 480},
        {"1120x480 (21:9 view)", 1120, 480},
        {"1280x960 (2x images)", 1280, 960},
        {"2240x960 (21:9, 2x)", 2240, 960},
        {"2560x1920 (4x images)", 2560, 1920},
        {"4480x1920 (21:9, 4x)", 4480, 1920},
    };
    for (const Size& s : sizes)
    {
        const size_t n = (size_t)s.w * s.h;
        std::vector<uint32_t> src(n);
        for (size_t i = 0; i < n; i++) src[i] = 0xFF000000u | (uint32_t)(i * 2654435761u);
        std::vector<uint8_t> dst(n * 4);
        const int reps = (int)(200000000 / n) + 1;
        const auto t0 = std::chrono::steady_clock::now();
        for (int r = 0; r < reps; r++) blupi::cna::ArgbToRgba(src.data(), dst.data(), n);
        const auto t1 = std::chrono::steady_clock::now();
        const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count() / reps;
        std::printf("%-24s %8.3f ms per frame  %7.0f MB/s  (%.1f%% of a 144 Hz frame)  check %u\n", s.name, ms,
                    n * 4 / 1e6 / (ms / 1000.0), ms / (1000.0 / 144) * 100.0, (unsigned)dst[n * 2]);
    }
    return 0;
}
