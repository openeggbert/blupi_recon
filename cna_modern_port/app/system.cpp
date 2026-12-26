#include "system.h"

#include <cstdlib>
#include <iostream>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#endif

namespace blupi::app {

namespace fs = std::filesystem;

#ifdef _WIN32

fs::path user_folder()
{
	if (const wchar_t* data = _wgetenv(L"APPDATA"); data && *data) return fs::path(data) / "blupi-modern";
	return "user";
}

void tell(const std::string& words)
{
	// A program with windows has no terminal, unless it was started from one.
	static const bool terminal = GetStdHandle(STD_ERROR_HANDLE) != nullptr || (AttachConsole(ATTACH_PARENT_PROCESS) && std::freopen("CONOUT$", "w", stderr));
	if (terminal) {
		std::cerr << words << std::flush;
		return;
	}
	std::wstring wide(static_cast<std::size_t>(MultiByteToWideChar(CP_UTF8, 0, words.c_str(), -1, nullptr, 0)), L'\0');
	MultiByteToWideChar(CP_UTF8, 0, words.c_str(), -1, wide.data(), static_cast<int>(wide.size()));
	MessageBoxW(nullptr, wide.c_str(), L"Blupi", MB_OK | MB_ICONINFORMATION);
}

#else

fs::path user_folder()
{
	if (const char* data = std::getenv("XDG_DATA_HOME"); data && *data) return fs::path(data) / "blupi-modern";
	if (const char* home = std::getenv("HOME"); home && *home) return fs::path(home) / ".local" / "share" / "blupi-modern";
	return "user";
}

void tell(const std::string& words) { std::cerr << words << std::flush; }

#endif

} // namespace blupi::app
