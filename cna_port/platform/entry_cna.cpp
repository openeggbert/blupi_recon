// The CNA programs' entry point: the counterpart of port/common/platform/entry.cpp (SDL_main), through
// CNA's own entry header (CNA/Platform/Entrypoint.hpp maps main to the platform's entry where one is
// needed: Android, iOS). It takes the CNA options (renderer_choice.h) out of the command line and runs the
// game's BlupiMain (port/games/*/game/main.cpp), whose launcher parses the rest.
#include "CNA/Platform/Entrypoint.hpp"

#include "renderer_choice.h"

#include <cstdio>
#include <cstring>
#include <string>

#ifdef __ANDROID__
#include <android/log.h>
#include <pthread.h>
#include <unistd.h>

namespace
{
// Android has no console: the program's stdout and stderr (the launcher's usage and messages, CNA's default
// log) go to logcat with the tag blupi-cna, line by line.
int g_pipe[2] = {-1, -1};
void* ForwardOutput(void*)
{
    char buffer[1024];
    size_t used = 0;
    for (;;)
    {
        const ssize_t n = read(g_pipe[0], buffer + used, sizeof(buffer) - 1 - used);
        if (n <= 0) break;
        used += (size_t)n;
        buffer[used] = 0;
        char* start = buffer;
        for (char* nl; (nl = strchr(start, '\n')) != nullptr; start = nl + 1)
        {
            *nl = 0;
            __android_log_write(ANDROID_LOG_INFO, "blupi-cna", start);
        }
        used = strlen(start);
        memmove(buffer, start, used);
        if (used == sizeof(buffer) - 1)
        {
            __android_log_write(ANDROID_LOG_INFO, "blupi-cna", buffer);
            used = 0;
        }
    }
    return nullptr;
}
void ForwardOutputToLogcat()
{
    if (g_pipe[0] >= 0 || pipe(g_pipe) != 0) return;
    setvbuf(stdout, nullptr, _IOLBF, 0);
    setvbuf(stderr, nullptr, _IONBF, 0);
    dup2(g_pipe[1], 1);
    dup2(g_pipe[1], 2);
    pthread_t thread;
    if (pthread_create(&thread, nullptr, ForwardOutput, nullptr) == 0) pthread_detach(thread);
}
}  // namespace
#endif

int BlupiMain(int argc, char** argv);

int main(int argc, char** argv)
{
#ifdef __ANDROID__
    ForwardOutputToLogcat();
    // The arguments the activity passed (cna_port/android: --data, --user and the development options).
    std::string line = "arguments:";
    for (int i = 1; i < argc; i++) line += std::string(" [") + argv[i] + "]";
    std::printf("%s\n", line.c_str());
#endif
    if (!blupi::cna::TakeCnaOptions(argc, argv)) return 2;
    if (blupi::cna::Options().listRenderers)
    {
        std::printf("%s\n", blupi::cna::AvailableRenderers().c_str());
        return 0;
    }
    if (!blupi::cna::ApplyRendererPreference()) return 2;
    const int result = BlupiMain(argc, argv);
    const int check = blupi::cna::PresentCheckExitCode();
    return result != 0 ? result : check;
}
