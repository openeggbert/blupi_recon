#undef rand
#undef srand
#include <cstdlib>
#include <cstring>
#include <deque>
#include <map>
#include "def.h"
#include "decor.h"
#include "event.h"
#include "misc.h"
#include "game/member_access.h"
#include "impl.h"
#include "recorder.h"
#include "menu_oracle.h"

#define PARTS(X) X(m_mouseSprite) X(m_bAllMissions)
BLUPI_MEMBER_ACCESS(Event, CEvent, PARTS)
#define DECOR_PARTS(X) X(m_blupiTransport) X(m_bCheatDoors) X(m_blupiPosMagic)
BLUPI_MEMBER_ACCESS(Decor, CDecor, DECOR_PARTS)

extern "C" void blupi_srand(unsigned int seed);

struct MenuOracle::Game {
	CMovie movie;
	CEvent event;
	CDecor* decor = nullptr;
	static void* operator new(std::size_t size) { return calloc(1, size); }
	static void operator delete(void* p) { free(p); }
};

// As DoInit in blupi.cpp does it.
MenuOracle::MenuOracle(const Setup& setup)
{
	g_recorder.folder = setup.data;
	g_recorder.texts = setup.texts;
	g_recorder.pads = setup.pads;
	g_recorder.movies = setup.movies;
	g_recorder.german = setup.german;
	g_recorder.files = setup.files;
	Oracle::Impl& w = world_.impl();
	w.sound.SetAudioVolume(MAXVOLUME);
	w.sound.SetMidiVolume(10);
	game_.reset(new Game);
	game_->decor = w.decor;
	w.decor->*Decor::m_blupiTransport = -1;             // Never set before the first tick.
	game_->event.Create(nullptr, nullptr, &w.pixmap, w.decor, &w.sound, &w.network, &game_->movie);
	game_->event.SetFullScreen(TRUE);
	game_->event.SetMouseType(MOUSETYPEGRA);
#if defined(ORACLE_SB1) || !_EGAMES
	game_->event.ChangePhase(WM_PHASE_INIT);            // Only Speedy Eggbert 2 has pictures of its publisher first.
#else
	game_->event.ChangePhase(WM_PHASE_INTRO1);
#endif
}
MenuOracle::~MenuOracle() = default;

// The message, and then what the buttons posted because of it.
void MenuOracle::send(unsigned message, std::uintptr_t w, std::intptr_t l)
{
	g_recorder.drawn.clear();
	g_recorder.posted.push_back({ message, w, l });
	while (!g_recorder.posted.empty()) {
		const Recorder::Posted p = g_recorder.posted.front();
		g_recorder.posted.pop_front();
		if (p.message == WM_CLOSE) { g_recorder.closed = true; continue; }
		if (game_->event.TreatEvent(p.message, p.w, p.l) || p.message != WM_KEYDOWN) continue;
		if (p.w == VK_F5) game_->event.SetSpeed(1);
		if (p.w == VK_F6) game_->event.SetSpeed(2);
		if (p.w == VK_F7) game_->event.SetSpeed(4);
		if (p.w == VK_F8) game_->event.SetSpeed(8);
	}
}

void MenuOracle::key(int k, bool down)
{
	const bool film = game_->event.IsMovie();
	send(down ? WM_KEYDOWN : WM_KEYUP, k, 0);
	// Windows told about the film cut short, and the game took it for its music.
	if (film && !game_->event.IsMovie()) world_.impl().sound.SuspendMusic();
}
void MenuOracle::type(unsigned char c) { send(WM_CHAR, c, 0); }
void MenuOracle::mouse(Mouse what, bool right, int x, int y, bool left_held, bool right_held, bool control)
{
	g_recorder.mouse_x = x;
	g_recorder.mouse_y = y;
	const unsigned message = what == Mouse::Move ? WM_MOUSEMOVE : what == Mouse::Down ? (right ? WM_RBUTTONDOWN : WM_LBUTTONDOWN) : (right ? WM_RBUTTONUP : WM_LBUTTONUP);
	send(message, (left_held ? MK_LBUTTON : 0) | (right_held ? MK_RBUTTON : 0) | (control ? MK_CONTROL : 0), (y & 0xffff) << 16 | (x & 0xffff));
}

// UpdateFrame in blupi.cpp.
static void update_frame(CEvent& event, CDecor& decor)
{
	event.ReadInput();
	const int phase = event.GetPhase();
	if ((phase == WM_PHASE_PLAY || phase == WM_PHASE_PLAYTEST || phase == WM_PHASE_BUILD) && !decor.GetPause()) {
		const int speed = event.GetSpeed();
		for (int i = 0; i < speed; i++) {
			decor.MoveStep(i == 0);
			event.DemoStep();
		}
	}
#if !defined(ORACLE_SB1) && _EGAMES
	if (phase == WM_PHASE_INTRO1 || phase == WM_PHASE_INTRO2) event.IntroStep();
#endif
	if (phase == WM_PHASE_INIT) event.DemoStep();
	if (phase == WM_PHASE_PLAYMOVIE || phase == WM_PHASE_WINMOVIE || phase == WM_PHASE_WINMOVIEDESIGN || phase == WM_PHASE_WINMOVIEMULTI) event.MovieToStart();
	if (phase != WM_PHASE_PLAY) return;
	const int term = decor.IsTerminated();
	if (event.IsPrivate()) {
		if (term != 0) event.ChangePhase(term == -1 ? WM_PHASE_LOSTDESIGN : WM_PHASE_WINMOVIEDESIGN);
	} else if (event.IsMulti()) {
		if (term != 0) event.ChangePhase(term == -1 ? WM_PHASE_LOSTMULTI : WM_PHASE_WINMOVIEMULTI);
	} else {
		if (term == -1) {
			event.GetWorldGroup();
			event.SetNbVies(decor.GetNbVies());
			event.ChangePhase(WM_PHASE_LOST);
		}
		if (term == -2) {
			event.SetNbVies(decor.GetNbVies());
			event.ChangePhase(WM_PHASE_WINMOVIE);
		}
		if (term >= 1) {
			event.SetNbVies(decor.GetNbVies());
			event.SetMission(term);
			event.ChangePhase(WM_PHASE_PLAY);
		}
	}
}

void MenuOracle::tick()
{
	CEvent& event = game_->event;
	g_recorder.drawn.clear();
	if (!event.IsMovie()) {
		update_frame(event, *game_->decor);
		g_recorder.drawn.clear();
		if (shows_world()) game_->decor->Build(RECT{ 0, 0, LXIMAGE, LYIMAGE }, event.GetLastMousePos());
		event.DrawButtons();
	}
}

void MenuOracle::set_pad(int x, int y, int buttons) { g_recorder.pad_x = x; g_recorder.pad_y = y; g_recorder.pad_buttons = buttons; }
void MenuOracle::movie_finished()
{
	g_recorder.drawn.clear();
	if (game_->event.IsMovie()) game_->event.StopMovie();
}

int MenuOracle::phase() const { return game_->event.GetPhase(); }
bool MenuOracle::shows_world() const
{
	const UINT p = game_->event.GetPhase();
	return p == WM_PHASE_PLAY || p == WM_PHASE_PLAYTEST || p == WM_PHASE_BUILD;
}
bool MenuOracle::closed() const { return g_recorder.closed; }
const std::vector<DrawCall>& MenuOracle::drawn() const { return g_recorder.drawn; }
const std::vector<DrawCall>& MenuOracle::map_drawn() const { return g_recorder.map_drawn; }
std::string MenuOracle::background() const
{
	const std::string& name = shows_world() ? g_recorder.region : g_recorder.background;
	return name.substr(0, name.find('.'));
}
std::string MenuOracle::movie() const { return g_recorder.movie; }
int MenuOracle::cursor() const { return game_->event.*Event::m_mouseSprite; }
MenuOracle::Music MenuOracle::music() const { return { g_recorder.music, g_recorder.music_starts, g_recorder.music_volume, g_recorder.music_playing }; }
int MenuOracle::sound_volume() const { return g_recorder.sound_volume; }
bool MenuOracle::true_backgrounds() const { return g_recorder.true_backgrounds; }
bool MenuOracle::true_scenery() const { return g_recorder.true_scenery; }
const std::map<std::string, std::vector<std::uint8_t>>& MenuOracle::files() const { return g_recorder.files; }
Snapshot MenuOracle::snapshot() const { return world_.snapshot(); }
void MenuOracle::align_doors_word() { game_->event.*Event::m_bAllMissions = game_->decor->*Decor::m_bCheatDoors; }
void MenuOracle::set_random(unsigned seed) { blupi_srand(seed); }
void MenuOracle::set_trail(int x, int y) { game_->decor->*Decor::m_blupiPosMagic = { x, y }; }
