// What the historical menus need besides the simulation's surroundings: the
// message queue, the mouse, music, films, game pads and the list of files.
#undef rand
#undef srand
#include <cstring>
#include <string>
#include "def.h"
#include "network.h"
#include "pixmap.h"
#include "sound.h"
#include "movie.h"
#include "misc.h"
#include <io.h>
#include <direct.h>
#include "recorder.h"

extern "C" int blupi_hist_remove(const char* path);

// --- Windows
BOOL PostMessage(HWND, UINT message, WPARAM w, LPARAM l)
{
	g_recorder.posted.push_back({ message, static_cast<std::uintptr_t>(w), static_cast<std::intptr_t>(l) });
	return TRUE;
}
BOOL GetCursorPos(POINT* p) { *p = { g_recorder.mouse_x, g_recorder.mouse_y }; return TRUE; }
BOOL ScreenToClient(HWND, POINT*) { return TRUE; }
BOOL ClientToScreen(HWND, POINT*) { return TRUE; }
BOOL SetCursorPos(int, int) { return TRUE; }
int ShowCursor(BOOL) { return 0; }
BOOL DeleteFile(LPCSTR path) { return blupi_hist_remove(path) == 0; }
POINT ConvLongToPos(LPARAM l) { return { static_cast<short>(l & 0xffff), static_cast<short>(l >> 16 & 0xffff) }; }

// --- Files
int _mkdir(const char*) { return 0; }
static std::map<std::string, std::vector<std::uint8_t>>::iterator g_next_file;
static int next_file(_finddata_t* found)
{
	for (; g_next_file != g_recorder.files.end(); ++g_next_file) {
		if (!g_next_file->first.ends_with(".xch")) continue;
		snprintf(found->name, sizeof(found->name), "%s", (g_next_file++)->first.c_str());
		return 0;
	}
	return -1;
}
intptr_t _findfirst(const char*, _finddata_t* found) { g_next_file = g_recorder.files.begin(); return next_file(found) == 0 ? 1 : -1; }
int _findnext(intptr_t, _finddata_t* found) { return next_file(found); }

// --- Game pads
UINT joyGetNumDevs() { return g_recorder.pads.size(); }
MMRESULT joyGetDevCaps(UINT id, JOYCAPS* caps, UINT) { snprintf(caps->szPname, sizeof(caps->szPname), "%s", g_recorder.pads[id].c_str()); return 0; }
MMRESULT joyGetPosEx(UINT, JOYINFOEX* info)
{
	info->dwXpos = g_recorder.pad_x;
	info->dwYpos = g_recorder.pad_y;
	info->dwButtons = g_recorder.pad_buttons;
	return 0;
}

// --- Pictures
#if defined(ORACLE_WITHOUT_TRUE_COLOURS)
// The demo of June 1998 did not know of them.
#elif defined(ORACLE_SB1)
BOOL CPixmap::GetTrueColorBack() { return g_recorder.true_backgrounds; }
#else
BOOL CPixmap::CacheAll(BOOL, HWND, BOOL, BOOL, BOOL, int, char* name, int)
{
	return BackgroundCache(0, name, {}, {}, FALSE);
}
BOOL CPixmap::GetBenchmarkSuccess() { return TRUE; }
BOOL CPixmap::GetTrueColorBack() { return g_recorder.true_backgrounds; }
BOOL CPixmap::GetTrueColorDecor() { return g_recorder.true_scenery; }
void CPixmap::SetTrueColorBack(BOOL on) { g_recorder.true_backgrounds = on; }
void CPixmap::SetTrueColorDecor(BOOL on) { g_recorder.true_scenery = on; }
#endif
BOOL CPixmap::SavePalette() { return TRUE; }
BOOL CPixmap::RestorePalette() { return TRUE; }
void CPixmap::MouseInvalidate() {}
void CPixmap::MouseShow(BOOL) {}
void CPixmap::SetMousePosSprite(POINT, int, BOOL) {}
void CPixmap::SetMouseSprite(int, BOOL) {}

// --- Sounds and music, as sound.cpp has it
BOOL CSound::GetEnable() { return TRUE; }
void CSound::SetAudioVolume(int v) { g_recorder.sound_volume = v; }
int CSound::GetAudioVolume() { return g_recorder.sound_volume; }
void CSound::SetMidiVolume(int v) { m_midiVolume = v; g_recorder.music_volume = v; }
int CSound::GetMidiVolume() { return g_recorder.music_volume; }
BOOL CSound::Cache(int, char*) { return TRUE; }
void CSound::Flush(int) {}
BOOL CSound::PlaySoundDS(int channel, int volume, int pan, int) { return Play(channel, volume, pan); }
#ifdef ORACLE_SB1
// The first game knew its music by the name of the file.
BOOL CSound::PlayMusic(HWND, LPSTR file)
{
	if (m_midiVolume == 0) return TRUE;
	m_lastMidiVolume = m_midiVolume;
	if (file != m_MIDIFilename) snprintf(m_MIDIFilename, sizeof(m_MIDIFilename), "%s", file);
	const std::string name = file;
	const auto digits = name.find_first_of("0123456789", name.find("music"));
	g_recorder.music = digits == std::string::npos ? 0 : std::atoi(name.c_str() + digits) + 1;
	g_recorder.music_playing = true;
	++g_recorder.music_starts;
	return TRUE;
}
BOOL CSound::RestartMusic()
{
	if (m_midiVolume == 0) return TRUE;
	return m_MIDIFilename[0] == 0 ? FALSE : PlayMusic(m_hWnd, m_MIDIFilename);
}
void CSound::SuspendMusic()
{
	if (m_nbSuspendSkip != 0) { --m_nbSuspendSkip; return; }
	g_recorder.music_playing = false;
}
void CSound::StopMusic() { SuspendMusic(); m_MIDIFilename[0] = 0; g_recorder.music = 0; }
BOOL CSound::IsPlayingMusic() { return m_MIDIFilename[0] != 0; }
#else
BOOL CSound::PlayMusic(HWND, int music)
{
	if (m_midiVolume == 0) return TRUE;
	m_lastMidiVolume = m_midiVolume;
	m_music = g_recorder.music = music;
	g_recorder.music_playing = true;
	++g_recorder.music_starts;
	return TRUE;
}
BOOL CSound::RestartMusic()
{
	if (m_midiVolume == 0) return TRUE;
	return m_music == 0 ? FALSE : PlayMusic(m_hWnd, m_music);
}
void CSound::SuspendMusic()
{
	if (m_nbSuspendSkip != 0) { --m_nbSuspendSkip; return; }
	g_recorder.music_playing = false;
}
void CSound::StopMusic() { SuspendMusic(); m_music = g_recorder.music = 0; }
BOOL CSound::IsPlayingMusic() { return m_music != 0; }
#endif
void CSound::AdaptVolumeMusic()
{
	if (m_midiVolume == m_lastMidiVolume) return;
	m_lastMidiVolume = m_midiVolume;
	RestartMusic();
}
void CSound::SetSuspendSkip(int nb) { m_nbSuspendSkip = nb; }

// --- Films
CMovie::CMovie() {}
CMovie::~CMovie() {}
BOOL CMovie::GetEnable() { return TRUE; }
static std::string movie_name(const char* path)
{
	std::string s = path;
	s = s.substr(s.find_last_of("\\/") + 1);
	return s.substr(0, s.find('.'));
}
BOOL CMovie::IsExist(char* path)
{
	for (const std::string& m : g_recorder.movies)
		if (m == movie_name(path)) return TRUE;
	return FALSE;
}
BOOL CMovie::Play(HWND, RECT, char* path) { g_recorder.movie = movie_name(path); return TRUE; }
void CMovie::Stop(HWND) { g_recorder.movie.clear(); }

// --- Connections: none
BOOL CNetwork::EnumProviders() { return TRUE; }
int CNetwork::GetNbProviders() { return 0; }
char* CNetwork::GetProviderName(int) { return nullptr; }
BOOL CNetwork::CreateProvider(int) { return FALSE; }
void CNetwork::FreeProviderList() {}
BOOL CNetwork::EnumSessions() { return FALSE; }
int CNetwork::GetNbSessions() { return 0; }
char* CNetwork::GetSessionName(int) { return nullptr; }
BOOL CNetwork::JoinSession(int, char*) { return FALSE; }
void CNetwork::FreeSessionList() {}
BOOL CNetwork::CreateSession(char*, char*) { return FALSE; }
BOOL CNetwork::Close() { return TRUE; }
