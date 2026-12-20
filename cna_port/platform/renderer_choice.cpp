// See renderer_choice.h.
#include "renderer_choice.h"

#include "CNA/GraphicsRendererSelection.hpp"
#include "CNA/GraphicsRendererType.hpp"

#include <cstdio>
#include <cstring>
#include <exception>

namespace blupi::cna
{
namespace
{
long g_checks = 0, g_mismatches = 0;
std::string g_failure;
}  // namespace

CnaOptions& Options()
{
    static CnaOptions options;
    return options;
}

bool TakeCnaOptions(int& argc, char** argv)
{
    CnaOptions& o = Options();
    if (argc > 0 && argv[0] != nullptr) o.programPath = argv[0];
    int out = 1;
    for (int i = 1; i < argc; i++)
    {
        const char* a = argv[i];
        if (std::strcmp(a, "--renderer") == 0)
        {
            if (i + 1 >= argc)
            {
                std::fprintf(stderr, "--renderer needs a name (%s)\n", AvailableRenderers().c_str());
                return false;
            }
            o.renderer = argv[++i];
        }
        else if (std::strcmp(a, "--list-renderers") == 0) o.listRenderers = true;
        else if (std::strcmp(a, "--cna-present-check") == 0) o.presentCheck = true;
        else argv[out++] = argv[i];
    }
    argc = out;
    argv[argc] = nullptr;
    return true;
}

bool ApplyRendererPreference()
{
    const CnaOptions& o = Options();
    if (o.renderer.empty()) return true;
    CNA::GraphicsRendererType type{};
    if (!CNA::tryParseGraphicsRendererName(o.renderer, type) || !CNA::GraphicsRendererSelection::IsAvailable(type))
    {
        std::fprintf(stderr, "renderer %s is not in this program (available: %s)\n", o.renderer.c_str(),
                     AvailableRenderers().c_str());
        return false;
    }
    try
    {
        CNA::GraphicsRendererSelection::SetPreferred(type);
    }
    catch (const std::exception& e)
    {
        std::fprintf(stderr, "renderer %s: %s\n", o.renderer.c_str(), e.what());
        return false;
    }
    return true;
}

std::string AvailableRenderers()
{
    std::string text;
    for (CNA::GraphicsRendererType type : CNA::GraphicsRendererSelection::GetAvailable())
    {
        if (!text.empty()) text += ", ";
        text += std::string(CNA::getGraphicsRendererName(type));
    }
    return text;
}

std::string ActiveRenderer()
{
    // Before a device exists (and in headless runs, which create none) there is no active renderer: the
    // one CNA would try is named instead.
    if (!CNA::GraphicsRendererSelection::IsLatched())
        return std::string(CNA::getGraphicsRendererName(CNA::GraphicsRendererSelection::GetSelected())) + " (not started)";
    return std::string(CNA::getGraphicsRendererName(CNA::GraphicsRendererSelection::GetActive()));
}

void RecordPresentCheck(long checks, long mismatches, const std::string& failure)
{
    g_checks += checks;
    g_mismatches += mismatches;
    if (g_failure.empty()) g_failure = failure;
}

int PresentCheckExitCode()
{
    if (!Options().presentCheck) return 0;
    std::fprintf(stderr, "cna-present-check: %s, %ld frames compared, %ld differ%s%s\n", ActiveRenderer().c_str(),
                 g_checks, g_mismatches, g_failure.empty() ? "" : ": ", g_failure.c_str());
    return g_mismatches != 0 ? 8 : 0;
}
}  // namespace blupi::cna

// For the Display options screen (cna_port/ui/options_screen.cpp), compiled in the game's context.
const char* PortCnaRendererName()
{
    static std::string name;
    name = blupi::cna::ActiveRenderer();
    return name.c_str();
}
