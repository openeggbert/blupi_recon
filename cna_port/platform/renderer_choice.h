// The CNA programs' own command-line options, taken out of argv before the SDL3 port's launcher parses
// the rest (cna_port/README.md, "Options"):
//   --renderer NAME     a renderer compiled into the program (OPENGLES3, OPENGL33, SDLGPU, WEBGPU, FNA3D,
//                       DIRECTX9, WEBGL2, SOFTWARE, HEADLESS, STUB); else CNA_GRAPHICS_RENDERER, else the
//                       build's default. CNA never silently changes it: an unavailable one is an error.
//   --list-renderers    print the renderers compiled in and exit
//   --cna-present-check tests: compare every presented frame read back from the back buffer with the
//                       uploaded frame (exit code 8 on a difference)
#ifndef BLUPI_CNA_RENDERER_CHOICE_H
#define BLUPI_CNA_RENDERER_CHOICE_H

#include <string>

namespace blupi::cna
{
struct CnaOptions
{
    std::string renderer;
    bool listRenderers = false;
    bool presentCheck = false;
    std::string programPath;   // argv[0]
};

CnaOptions& Options();
// Takes the options above out of argv (argc shrinks). False with a message on a malformed one.
bool TakeCnaOptions(int& argc, char** argv);
// Applies --renderer (before the CNA game exists). False with a message for an unknown name.
bool ApplyRendererPreference();
// "OPENGLES3, OPENGL33, ..." (compiled in), and the active renderer's name once a device exists.
std::string AvailableRenderers();
std::string ActiveRenderer();

// Tests (--cna-present-check): the results recorded when the CNA game ends.
void RecordPresentCheck(long checks, long mismatches, const std::string& failure);
int PresentCheckExitCode();   // 0, or 8 after a difference
}  // namespace blupi::cna

#endif
