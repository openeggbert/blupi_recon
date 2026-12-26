// What the historical simulation needs around it: pictures, sounds, network,
// strings, files and the C library's random numbers. Everything is recorded.
#undef rand       // The forced headers of the historical code redirect it.
#undef srand
#include <algorithm>
#include <cctype>
#include <filesystem>
#include <fstream>
#include <utility>
#include "def.h"
#include "decor.h"
#include "misc.h"
#include "recorder.h"

Recorder g_recorder;

// --- The Microsoft C library
static unsigned int g_seed = 1, g_seed_when_opened = 1;
extern "C" int blupi_rand(void)
{
	g_seed = g_seed * 214013u + 2531011u;
	return g_seed >> 16 & 0x7fff;
}
extern "C" void blupi_srand(unsigned int seed) { g_seed = seed; }
extern "C" unsigned int oracle_rand_state() { return g_seed; }

// --- misc.cpp
void InitHInstance(HINSTANCE) {}
void OutputDebug(char*) {}
void LoadString(UINT id, char* buffer, int size)
{
	const auto it = g_recorder.texts.find(id);
	snprintf(buffer, size, "%s", (it == g_recorder.texts.end() ? "text " + std::to_string(id) : it->second).c_str());
}
void ChangeSprite(int) {}
void InitRandom() { blupi_srand(1); }
int Random(int min, int max) { return min + blupi_rand() % (max - min + 1); }
void AddCDPath(char*) {}
void AddUserPath(char*) {}
extern "C" const char* blupi_version_text(void) { return "1.0"; }
extern "C" int blupi_language_de(void) { return g_recorder.german; }

// --- Files: the installed game is only read, everything written stays here.
struct BlupiFile { std::vector<std::uint8_t>* bytes; int _flag; std::size_t at; };     // The historical code reads _flag.

static std::string plain_name(const char* path)
{
	std::string s = path;
	s = s.substr(s.find_last_of("/\\") + 1);
	std::ranges::transform(s, s.begin(), [](unsigned char c) { return std::tolower(c); });
	return s;
}

static std::vector<std::uint8_t>* find_file(const std::string& name)
{
	if (const auto it = g_recorder.files.find(name); it != g_recorder.files.end()) return &it->second;
	for (const auto& e : std::filesystem::directory_iterator(g_recorder.folder)) {
		if (plain_name(e.path().string().c_str()) != name || name.starts_with("info")) continue;       // The Speedy Eggbert Demo came with a player of its makers.
		std::ifstream in(e.path(), std::ios::binary);
		auto& f = g_recorder.files[name];
		f.assign(std::istreambuf_iterator<char>(in), {});
		return &f;
	}
	return nullptr;
}

extern "C" BlupiFile* blupi_hist_fopen(const char* path, const char* mode)
{
	const std::string name = plain_name(path);
	if (mode[0] == 'w') {
		auto& f = g_recorder.files[name];
		f.clear();
		return new BlupiFile{ &f, 0, 0 };
	}
	auto* f = find_file(name);
	g_seed_when_opened = g_seed;
	return f ? new BlupiFile{ f, 0, 0 } : nullptr;
}
extern "C" int blupi_hist_fclose(BlupiFile* f) { delete f; return 0; }
extern "C" int blupi_hist_remove(const char* path) { g_recorder.files.erase(plain_name(path)); return 0; }
extern "C" size_t blupi_hist_fread(void* to, size_t size, size_t count, BlupiFile* f)
{
	const size_t n = std::min(count, (f->bytes->size() - f->at) / size);
	memcpy(to, f->bytes->data() + f->at, n * size);
	f->at += n * size;
	return n;
}
extern "C" size_t blupi_hist_fwrite(const void* from, size_t size, size_t count, BlupiFile* f)
{
	const auto* p = static_cast<const std::uint8_t*>(from);
	f->bytes->insert(f->bytes->end(), p, p + size * count);
	return count;
}

// --- Sounds
CSound::CSound() {}
CSound::~CSound() {}
BOOL CSound::Play(int channel, int volume, int pan) { g_recorder.sounds.push_back({ SoundCall::Move, channel, volume, pan }); return TRUE; }
BOOL CSound::StopSound(int channel) { g_recorder.sounds.push_back({ SoundCall::Stop, channel, 0, 0 }); return TRUE; }
BOOL CSound::PlayImage(int channel, POINT pos, int) { g_recorder.sounds.push_back({ SoundCall::Play, channel, pos.x, pos.y }); return TRUE; }
BOOL CSound::PlayImage(int channel, POINT pos, int, int loop)
{
	g_recorder.sounds.push_back({ loop ? SoundCall::Loop : SoundCall::Play, channel, pos.x, pos.y });
	return TRUE;
}

// --- Pictures
// The original can lose its mind (a number of lives in the millions, after it
// wrote beyond a list): then not everything it draws is kept.
static void draw(const DrawCall& call)
{
	constexpr std::size_t kMost = 20000;
	if (g_recorder.drawn.size() < kMost) g_recorder.drawn.push_back(call);
}
CPixmap::CPixmap() {}
CPixmap::~CPixmap() {}
#ifndef ORACLE_SB1
BOOL CPixmap::BackgroundCache(int channel, char* name, POINT, POINT, BOOL)
{
	if (channel == CHBACK) g_recorder.background = plain_name(name);
	if (channel == CHDECOR) g_recorder.region = plain_name(name);
	return TRUE;
}
#endif
#ifdef ORACLE_SB1
#ifndef ORACLE_WITHOUT_TRUE_COLOURS
BOOL CPixmap::GetTrueColorDecor() { return TRUE; }
#endif
BOOL CPixmap::Cache(int channel, char* name, POINT, POINT, BOOL)
{
	if (channel == CHBACK) g_recorder.background = plain_name(name);
	if (channel == CHDECOR) g_recorder.region = plain_name(name);
	return TRUE;
}
#endif
BOOL CPixmap::DrawIcon(int, int channel, int rank, POINT pos, int, BOOL) { draw({ DrawCall::Icon, channel, rank, pos.x, pos.y }); return TRUE; }
BOOL CPixmap::DrawIconDemi(int, int channel, int rank, POINT pos, int, BOOL) { draw({ DrawCall::HalfIcon, channel, rank, pos.x, pos.y }); return TRUE; }
void CPixmap::QuickIcon(int channel, int rank, POINT pos) { draw({ DrawCall::Icon, channel, rank, pos.x, pos.y }); }
BOOL CPixmap::DrawPart(int, int channel, POINT dest, RECT r, int, BOOL)
{
	draw({ DrawCall::Part, channel, 0, dest.x, dest.y, r.left, r.top, r.right, r.bottom });
	return TRUE;
}
BOOL CPixmap::DrawImage(int, int channel, RECT r, int)
{
	draw({ DrawCall::Image, channel, 0, 0, 0, r.left, r.top, r.right, r.bottom });
	return TRUE;
}
BOOL CPixmap::DrawMap(int, RECT, RECT)
{
	g_recorder.map_drawn = std::exchange(g_recorder.drawn, {});
	std::erase_if(g_recorder.sounds, [](const SoundCall& s) { return s.sound == SOUND_BLITZ; });    // Its thunder is not heard here,
	g_seed = g_seed_when_opened;                                                                    // and it does not decide what comes next.
	return TRUE;
}
RECT CPixmap::GetClipping() { return RECT{ 0, 0, LXIMAGE, LYIMAGE }; }
void CPixmap::SetClipping(RECT) {}

// As in Windows: empty rectangles never meet, and the result of no meeting is empty.
BOOL IntersectRect(RECT* out, const RECT* a, const RECT* b)
{
	const RECT r{ std::max(a->left, b->left), std::max(a->top, b->top), std::min(a->right, b->right), std::min(a->bottom, b->bottom) };
	const bool meet = r.left < r.right && r.top < r.bottom;
	*out = meet ? r : RECT{};
	return meet;
}

// --- Network
CNetwork::CNetwork() { m_bHost = TRUE; }
CNetwork::~CNetwork() {}
BOOL CNetwork::Send(LPVOID data, DWORD size, DWORD flags)
{
	const auto* bytes = static_cast<const std::uint8_t*>(data);
	g_recorder.sent.push_back({ 0, { bytes, bytes + size }, flags != 0 });
	return TRUE;
}
BOOL CNetwork::Receive(LPVOID to, DWORD size, LPDWORD player)
{
	if (g_recorder.inbox.empty()) return FALSE;
	const Recorder::Packet& p = g_recorder.inbox.front();
	memcpy(to, p.bytes.data(), std::min<std::size_t>(size, p.bytes.size()));
	*player = p.from;
	g_recorder.inbox.pop_front();
	return TRUE;
}
BOOL CNetwork::IsHost() { return m_bHost; }
