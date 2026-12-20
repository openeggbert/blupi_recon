// The CNA programs' identity (app/identity.cpp): their own names, not the SDL3 port's.
#include <cstdio>
#include <string>

static std::string run(const std::string& command)
{
    std::string out;
    if (FILE* p = popen(command.c_str(), "r"))
    {
        char buf[256];
        while (fgets(buf, sizeof buf, p)) out += buf;
        pclose(p);
    }
    return out;
}

int main(int argc, char** argv)
{
    int failures = 0;
    for (int i = 1; i < argc; i++)
    {
        const std::string out = run(std::string("\"") + argv[i] + "\" --version");
        const bool cna = out.find("-cna ") != std::string::npos && out.find("sdl3") == std::string::npos;
        std::printf("%s: %s", argv[i], out.c_str());
        if (!cna) failures++;
        const std::string help = run(std::string("\"") + argv[i] + "\" --help");
        if (help.find("-cna.json") == std::string::npos || help.find("sdl3.json") != std::string::npos)
        {
            std::printf("  settings file is not the CNA program's\n");
            failures++;
        }
    }
    return failures ? 1 : 0;
}
