// The CNA programs' identity. The SDL3 port's game adapters (port/games/*/game/main.cpp, compiled
// unchanged) name their program, settings file and user folder after SDL3 ("blupi-sdl3",
// "blupi-sdl3.json", "Speedy Blupi SDL3") and call blupi::app::Run. In the CNA programs that call is
// renamed to CnaRun (cmake/programs.cmake: main.cpp is compiled with Run=CnaRun), which gives the CNA
// names -- blupi-cna, blupi-cna.json, "Speedy Blupi CNA" -- so the two ports never share settings or
// saves, and then runs the unchanged launcher. The multiplayer protocol identity stays the SDL3 port's
// (port/common/net), so CNA and SDL3 players can play together.
#include "app/launcher.h"

#include <string>

namespace blupi::app
{
namespace
{
std::string Renamed(const char* text)
{
    std::string s = text != nullptr ? text : "";
    for (const char* from : {"sdl3", "SDL3"})
    {
        const std::string to = from[0] == 's' ? "cna" : "CNA";
        for (size_t at = s.find(from); at != std::string::npos; at = s.find(from, at + to.size()))
            s.replace(at, 4, to);
    }
    return s;
}
}  // namespace

int CnaRun(int argc, char** argv, Game& game)
{
    static std::string name, settingsFile, userApp;
    name = Renamed(game.name);
    settingsFile = Renamed(game.settingsFile);
    userApp = Renamed(game.userApp);
    game.name = name.c_str();
    game.settingsFile = settingsFile.c_str();
    game.userApp = userApp.c_str();
    return Run(argc, argv, game);
}
}  // namespace blupi::app
