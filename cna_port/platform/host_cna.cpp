// The CNA host: port/common/platform/host.h implemented on CNA's public API, in place of the SDL3 port's
// host.cpp. The launcher, the game adapters and the historical code above it are unchanged.
//
// Every host event is made from the CNA platform event CNA itself received (capture_platform.h), the way
// host.cpp makes it from the SDL event: the same Win32 virtual keys, auto-repeat flag, cp1252 text,
// frame-relative mouse coordinates, gamepad-as-keyboard mapping and touch controls. Where host.cpp asked
// SDL for state (buttons, modifiers), the state is tracked from the same event stream.
//
// Headless runs (--headless; the automated tests) create no CNA game at all, as the SDL3 host opens no
// window or audio device: they never present, so they are the same in both ports.
#include "platform/host.h"
#include "platform/cursor.h"

#include "capture_platform.h"
#include "cna_audio.h"
#include "cna_files.h"
#include "cna_game.h"
#include "renderer_choice.h"
#include "touch_cna.h"

#include "CNA/Logger.hpp"
#include "CNA/Platform/PlatformFactory.hpp"
#include "Microsoft/Xna/Framework/GameWindow.hpp"
#include "Microsoft/Xna/Framework/PlayerIndex.hpp"
#include "Microsoft/Xna/Framework/Graphics/Texture2D.hpp"
#include "Microsoft/Xna/Framework/Input/GamePad.hpp"
#include "Microsoft/Xna/Framework/Input/GamePadState.hpp"
#include "Microsoft/Xna/Framework/Input/Keyboard.hpp"
#include "Microsoft/Xna/Framework/Input/Mouse.hpp"
#include "Microsoft/Xna/Framework/Input/MouseCursor.hpp"
#include "Microsoft/Xna/Framework/Input/TextInputEXT.hpp"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#endif
#ifdef __ANDROID__
#include <android/log.h>
#endif
#ifdef __APPLE__
#include <TargetConditionals.h>
#endif
#if defined(__APPLE__) && TARGET_OS_IPHONE
#define BLUPI_CNA_IOS 1
#else
#define BLUPI_CNA_IOS 0
#endif

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <filesystem>
#include <fstream>
#include <map>
#include <memory>
#include <thread>
#include <utility>
#include <variant>
#include <vector>

namespace blupi::host
{
namespace
{
namespace P = CNA::Platform;
namespace X = Microsoft::Xna::Framework;
namespace XI = Microsoft::Xna::Framework::Input;

std::unique_ptr<cna::PortGame> g_game;
cna::CapturePlatform* g_capture = nullptr;

int  g_width = 0, g_height = 0;     // the game's frame
int  g_viewWidth = 0, g_frameX = 0; // the presented view; the frame's x in it (widescreen)
int  g_frameScale = 1;              // set_frame_scale
bool g_autoWide = false;
bool g_integerScale = false;
bool g_headless = false;
bool g_verbose = false;
std::deque<Event> g_pending;        // translated events, in CNA's order
bool g_pumped = false;              // poll_event pumped CNA since the queue last ran dry

#if defined(__ANDROID__) || BLUPI_CNA_IOS
const bool g_touchControls = true;  // on-screen controls in play (touch_cna.h)
#else
const bool g_touchControls = false;
#endif
uint64_t g_mouseFinger = 0;         // the finger acting as the mouse
bool g_mouseFingerDown = false;
std::vector<uint32_t> g_touchCanvas;
bool g_overlayShown = false;

// Mouse and modifier state after the latest event (host.cpp asked SDL for them).
float g_mouseWX = -1, g_mouseWY = -1;   // window points
bool g_leftDown = false, g_rightDown = false;
uint16_t g_modifiers = 0;

void (*g_waitBefore)() = nullptr;           // set_event_wait_hooks
void (*g_waitAfter)() = nullptr;
void (*g_background)(bool) = nullptr;       // set_background_handler
struct WaitScope
{
    WaitScope() { if (g_waitBefore) g_waitBefore(); }
    ~WaitScope() { if (g_waitAfter) g_waitAfter(); }
};

// --- Cursors (MouseType 2 and 3: the original's Windows cursors) ----------------------------------------
bool g_gameCursorSet = false;
GameCursor g_gameCursor = GameCursor::Arrow;
int g_gameCursorScale = 0;
bool g_systemCursorWanted = true;
bool g_gameCursorEmpty = false;
std::unique_ptr<X::Graphics::Texture2D> g_cursorTexture;
std::unique_ptr<XI::MouseCursor> g_cursor;

void update_cursor_visibility()
{
    if (g_game) g_game->setIsMouseVisibleProperty(g_systemCursorWanted && !g_gameCursorEmpty);
}

int cursor_scale()
{
    P::IPlatformWindow* window = g_game ? g_game->PlatformWindow() : nullptr;
    if (window == nullptr || g_height <= 0) return 1;
    const P::WindowBounds bounds = window->GetClientBounds();
    return bounds.height / g_height > 1 ? bounds.height / g_height : 1;
}

XI::MouseCursor& system_cursor(GameCursor cursor)
{
    switch (cursor)
    {
    case GameCursor::Pointer: return XI::MouseCursor::getHandProperty();
    case GameCursor::Wait: return XI::MouseCursor::getWaitProperty();
    case GameCursor::ArrowU: case GameCursor::ArrowD: return XI::MouseCursor::getSizeNSProperty();
    case GameCursor::ArrowL: case GameCursor::ArrowR: return XI::MouseCursor::getSizeWEProperty();
    case GameCursor::ArrowUL: case GameCursor::ArrowDR: return XI::MouseCursor::getSizeNWSEProperty();
    case GameCursor::ArrowUR: case GameCursor::ArrowDL: return XI::MouseCursor::getSizeNESWProperty();
    default: return XI::MouseCursor::getArrowProperty();
    }
}

void apply_game_cursor()
{
    if (!g_game) return;
    const int scale = cursor_scale();
    const CursorImage& original = game_cursor_image(g_gameCursor);
    g_gameCursorEmpty = g_gameCursor == GameCursor::Empty;
    bool custom = false;
    if (!original.argb.empty() && !g_gameCursorEmpty)
    {
        try
        {
            const CursorImage image = scale_cursor(original, scale);
            std::vector<uint8_t> rgba(image.argb.size() * 4);
            for (size_t i = 0; i < image.argb.size(); i++)
            {
                const uint32_t p = image.argb[i];
                rgba[i * 4] = (uint8_t)(p >> 16);
                rgba[i * 4 + 1] = (uint8_t)(p >> 8);
                rgba[i * 4 + 2] = (uint8_t)p;
                rgba[i * 4 + 3] = (uint8_t)(p >> 24);
            }
            auto texture = std::make_unique<X::Graphics::Texture2D>(g_game->getGraphicsDeviceProperty(), image.width,
                                                                   image.height);
            g_game->getGraphicsDeviceProperty().getTexturesProperty()(0, nullptr);
            texture->SetData(rgba.data(), (int)rgba.size());
            auto cursor = std::make_unique<XI::MouseCursor>(
                XI::MouseCursor::FromTexture2D(*texture, image.hotX, image.hotY));
            XI::Mouse::SetCursor(*cursor);
            g_cursor = std::move(cursor);
            g_cursorTexture = std::move(texture);
            custom = true;
        }
        catch (const std::exception& e)
        {
            log_debug((std::string("custom cursor unavailable: ") + e.what()).c_str());
        }
    }
    if (!custom && !g_gameCursorEmpty) XI::Mouse::SetCursor(system_cursor(g_gameCursor));
    g_gameCursorScale = scale;
    update_cursor_visibility();
}

// --- Gamepads ------------------------------------------------------------------------------------------
// The gamepad as the keyboard (set_gamepad_keys): host.cpp's logic, verbatim, over CNA's controller
// events. Sources are (device, button or stick direction); a key is pressed once while any source holds it.
bool g_padKeysOn = false;
GamepadKeys g_padKeys;
std::map<int, int> g_padHeld;
std::map<std::pair<P::DeviceId, int>, int> g_padSources;
constexpr int kStickOn = 16384, kStickOff = 12000;
constexpr int kVkLeft = 0x25, kVkUp = 0x26, kVkRight = 0x27, kVkDown = 0x28;

void fill_buttons(Event& e)
{
    e.leftDown = g_leftDown;
    e.rightDown = g_rightDown;
    e.shift = (g_modifiers & (uint16_t)P::KeyModifier::Shift) != 0;
    e.control = (g_modifiers & (uint16_t)P::KeyModifier::Control) != 0;
}

void pad_key(int vk, bool down)
{
    if (vk == 0) return;
    int& count = g_padHeld[vk];
    const int before = count;
    count += down ? 1 : -1;
    if (count < 0) count = 0;
    if ((before == 0) == (count == 0)) return;
    Event e{count ? EventType::KeyDown : EventType::KeyUp};
    e.key = vk;
    fill_buttons(e);
    g_pending.push_back(e);
}

void pad_source(P::DeviceId pad, int source, int vk, bool down)
{
    const auto key = std::make_pair(pad, source);
    auto it = g_padSources.find(key);
    if (down)
    {
        if (it != g_padSources.end() || vk == 0) return;
        g_padSources[key] = vk;
        pad_key(vk, true);
    }
    else if (it != g_padSources.end())
    {
        const int held = it->second;
        g_padSources.erase(it);
        pad_key(held, false);
    }
}

int pad_button_key(P::GamepadButton button)
{
    const GamepadKeys& k = g_padKeys;
    switch (button)
    {
    case P::GamepadButton::A: return k.south;
    case P::GamepadButton::B: return k.east;
    case P::GamepadButton::X: return k.west;
    case P::GamepadButton::Y: return k.north;
    case P::GamepadButton::Start: return k.start;
    case P::GamepadButton::Back: return k.back;
    case P::GamepadButton::LeftShoulder: return k.leftShoulder;
    case P::GamepadButton::RightShoulder: return k.rightShoulder;
    case P::GamepadButton::DPadLeft: return k.arrows ? kVkLeft : 0;
    case P::GamepadButton::DPadRight: return k.arrows ? kVkRight : 0;
    case P::GamepadButton::DPadUp: return k.arrows ? kVkUp : 0;
    case P::GamepadButton::DPadDown: return k.arrows ? kVkDown : 0;
    default: return 0;
    }
}

void pad_axis(P::DeviceId pad, P::GamepadAxis axis, float valueFloat)
{
    if (!g_padKeys.arrows || (axis != P::GamepadAxis::LeftThumbstickX && axis != P::GamepadAxis::LeftThumbstickY)) return;
    // CNA's axis values are -1..1 with the stick's own sign (down positive, as SDL's); host.cpp's
    // thresholds are in SDL's -32768..32767.
    const int value = (int)std::lround(valueFloat * 32767.0f);
    const bool x = axis == P::GamepadAxis::LeftThumbstickX;
    const int negative = 1000 + (x ? 0 : 1) * 2, positive = negative + 1;
    const int vkNegative = x ? kVkLeft : kVkUp, vkPositive = x ? kVkRight : kVkDown;
    const bool negativeHeld = g_padSources.count({pad, negative}) != 0;
    const bool positiveHeld = g_padSources.count({pad, positive}) != 0;
    pad_source(pad, negative, vkNegative, value <= -kStickOn || (negativeHeld && value <= -kStickOff));
    pad_source(pad, positive, vkPositive, value >= kStickOn || (positiveHeld && value >= kStickOff));
}

void pad_release_all(P::DeviceId pad, bool everyPad)
{
    for (auto it = g_padSources.begin(); it != g_padSources.end();)
    {
        if (!everyPad && it->first.first != pad) { ++it; continue; }
        const int held = it->second;
        it = g_padSources.erase(it);
        pad_key(held, false);
    }
}

// --- View width ----------------------------------------------------------------------------------------
void apply_view_width(int width)
{
    if (width < g_width) width = g_width;
    g_viewWidth = width;
    g_frameX = (g_viewWidth - g_width) / 2;
    if (g_game) g_game->SetView(g_viewWidth, g_height, g_frameScale);
}

void update_auto_width()
{
    if (!g_autoWide || g_headless || !g_game) return;
    P::IPlatformWindow* window = g_game->PlatformWindow();
    if (window == nullptr) return;
    const P::WindowSize size = window->GetPixelSize();
    if (size.width <= 0 || size.height <= 0) return;
    int width = (int)((long long)g_height * size.width / size.height);
    if (width > kMaxViewWidth) width = kMaxViewWidth;
    width &= ~1;
    if (width != g_viewWidth) apply_view_width(width);
}

// --- Event translation (host.cpp translate) ------------------------------------------------------------
int to_virtual_key(P::KeyCode code)
{
    const int k = (int)code;   // CNA's KeyCode is XNA's Keys, numbered as Win32 virtual keys
    if (k >= 'A' && k <= 'Z') return k;
    if (k >= '0' && k <= '9') return k;
    if (k >= 0x70 && k <= 0x7B) return k;   // F1..F12
    if (k >= 0x60 && k <= 0x69) return k;   // numeric keypad 0..9
    switch (code)
    {
    case P::KeyCode::Back: return 0x08;
    case P::KeyCode::Tab: return 0x09;
    case P::KeyCode::Enter: return 0x0D;
    case P::KeyCode::LeftShift: case P::KeyCode::RightShift: return 0x10;
    case P::KeyCode::LeftControl: case P::KeyCode::RightControl: return 0x11;
    case P::KeyCode::LeftAlt: case P::KeyCode::RightAlt: return 0x12;
    case P::KeyCode::Pause: return 0x13;
    case P::KeyCode::Escape: return 0x1B;   // Android Back arrives as Escape too (pause, back)
    case P::KeyCode::Space: return 0x20;
    case P::KeyCode::PageUp: return 0x21;
    case P::KeyCode::PageDown: return 0x22;
    case P::KeyCode::End: return 0x23;
    case P::KeyCode::Home: return 0x24;
    case P::KeyCode::Left: return 0x25;
    case P::KeyCode::Up: return 0x26;
    case P::KeyCode::Right: return 0x27;
    case P::KeyCode::Down: return 0x28;
    case P::KeyCode::Insert: return 0x2D;
    case P::KeyCode::Delete: return 0x2E;
    default: return 0;
    }
}

int to_cp1252(uint32_t cp)
{
    if (cp < 0x80 || (cp >= 0xA0 && cp <= 0xFF)) return (int)cp;
    static const uint16_t high[32] = {
        0x20AC, 0, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017D, 0,
        0, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0, 0x017E, 0x0178};
    for (int i = 0; i < 32; i++)
        if (high[i] == cp) return 0x80 + i;
    return 0;
}

uint32_t next_utf8(const std::string& s, size_t& i)
{
    const unsigned char c = (unsigned char)s[i++];
    if (c < 0x80) return c;
    int extra = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : c >= 0xC0 ? 1 : 0;
    uint32_t cp = c & (0x3F >> extra);
    while (extra-- > 0 && i < s.size()) cp = (cp << 6) | ((unsigned char)s[i++] & 0x3F);
    return cp;
}

void set_position(Event& e, float wx, float wy)
{
    float lx = wx, ly = wy;
    if (g_game) g_game->WindowToLogical(wx, wy, lx, ly);
    e.x = (int)std::floor(lx) - g_frameX;   // frame coordinates
    e.y = (int)std::floor(ly);
    e.inside = e.x >= 0 && e.y >= 0 && e.x < g_width && e.y < g_height;
}

void push(const Event& e) { g_pending.push_back(e); }

void translate(const P::PlatformEvent& any)
{
    if (const auto* q = std::get_if<P::QuitEvent>(&any))
    {
        (void)q;
        push(Event{EventType::Quit});
        return;
    }
    if (const auto* w = std::get_if<P::WindowEvent>(&any))
    {
        switch (w->kind)
        {
        case P::WindowEventKind::CloseRequested: push(Event{EventType::Quit}); break;
        case P::WindowEventKind::FocusGained:
            if (g_gameCursorSet) apply_game_cursor();
            else update_cursor_visibility();
            push(Event{EventType::FocusGained});
            break;
        case P::WindowEventKind::FocusLost: push(Event{EventType::FocusLost}); break;
        case P::WindowEventKind::PixelSizeChanged:
        case P::WindowEventKind::Resized:
            update_auto_width();
            if (g_gameCursorSet && cursor_scale() != g_gameCursorScale) apply_game_cursor();
            break;
        default: break;
        }
        return;
    }
    if (const auto* k = std::get_if<P::KeyEvent>(&any))
    {
        g_modifiers = k->modifiers;
        // Port-level shortcut, not seen by the game: Alt+Enter toggles fullscreen.
        if (k->pressed && k->keycode == P::KeyCode::Enter && (k->modifiers & (uint16_t)P::KeyModifier::Alt))
        {
            if (!k->repeat) toggle_fullscreen();
            return;
        }
        const int vk = to_virtual_key(k->keycode);
        if (vk == 0) return;
        Event e{k->pressed ? EventType::KeyDown : EventType::KeyUp};
        e.key = vk;
        e.repeat = k->repeat;
        fill_buttons(e);
        push(e);
        return;
    }
    if (const auto* t = std::get_if<P::TextInputEvent>(&any))
    {
        for (size_t i = 0; i < t->text.size();)
        {
            const int c = to_cp1252(next_utf8(t->text, i));
            if (c >= 0x20)
            {
                Event e{EventType::Text};
                e.ch = c;
                push(e);
            }
        }
        return;
    }
    if (const auto* m = std::get_if<P::MouseMotionEvent>(&any))
    {
        if (m->synthesizedFromTouch && g_touchControls) return;   // the touch controls' own mouse instead
        g_mouseWX = m->x;
        g_mouseWY = m->y;
        Event e{EventType::MouseMove};
        set_position(e, m->x, m->y);
        fill_buttons(e);
        push(e);
        return;
    }
    if (const auto* b = std::get_if<P::MouseButtonEvent>(&any))
    {
        if (b->synthesizedFromTouch && g_touchControls) return;
        if (b->button != 1 && b->button != 3) return;   // SDL numbering: 1 left, 3 right
        g_mouseWX = b->x;
        g_mouseWY = b->y;
        if (b->button == 1) g_leftDown = b->pressed;
        else g_rightDown = b->pressed;
        Event e{b->pressed ? EventType::MouseDown : EventType::MouseUp};
        e.button = b->button == 1 ? 1 : 2;
        set_position(e, b->x, b->y);
        fill_buttons(e);
        push(e);
        return;
    }
    if (const auto* t = std::get_if<P::TouchEvent>(&any))
    {
        if (!g_touchControls || !g_game) return;
        // A gesture the system cancelled ends like a lifted finger (no key stays held).
        const int type = t->kind == P::TouchEventKind::Down ? 0
                       : (t->kind == P::TouchEventKind::Up || t->kind == P::TouchEventKind::Cancelled) ? 2 : 1;
        const int ow = g_game->OutputWidth(), oh = g_game->OutputHeight();
        const float px = t->x * (float)ow, py = t->y * (float)oh;   // normalised touch coordinates
        std::vector<touch::KeyChange> keys;
        if (touch::finger(type, t->fingerId, px, py, ow, oh, keys))
        {
            for (const touch::KeyChange& k : keys)
            {
                Event e{k.down ? EventType::KeyDown : EventType::KeyUp};
                e.key = k.vk;
                push(e);
            }
            return;
        }
        // Any other finger (one at a time) is the mouse's left button.
        if (type == 0 && g_mouseFingerDown) return;
        if (type != 0 && (!g_mouseFingerDown || t->fingerId != g_mouseFinger)) return;
        const float ppp = g_game->PixelsPerPoint();
        const float wx = px / ppp, wy = py / ppp;
        g_mouseWX = wx;
        g_mouseWY = wy;
        Event move{EventType::MouseMove};
        set_position(move, wx, wy);
        if (type == 0)
        {
            g_mouseFinger = t->fingerId;
            g_mouseFingerDown = true;
            g_leftDown = true;
            push(move);
            Event down{EventType::MouseDown};
            down.button = 1;
            set_position(down, wx, wy);
            down.leftDown = true;
            push(down);
            return;
        }
        if (type == 2)
        {
            g_mouseFingerDown = false;
            g_leftDown = false;
            Event up{EventType::MouseUp};
            up.button = 1;
            set_position(up, wx, wy);
            push(up);
            return;
        }
        move.leftDown = true;
        push(move);
        return;
    }
    if (const auto* d = std::get_if<P::DeviceEvent>(&any))
    {
        if (d->kind == P::InputDeviceKind::Gamepad && !d->connected) pad_release_all(d->device, false);
        return;
    }
    if (const auto* cb = std::get_if<P::ControllerButtonEvent>(&any))
    {
        if (g_padKeysOn)
        {
            pad_source(cb->device, (int)cb->button, pad_button_key(cb->button), cb->pressed);
            return;
        }
        // Port convenience, not seen as a joystick button by the game: Start is the Escape key.
        if (cb->button != P::GamepadButton::Start) return;
        Event e{cb->pressed ? EventType::KeyDown : EventType::KeyUp};
        e.key = 0x1B;
        fill_buttons(e);
        push(e);
        return;
    }
    if (const auto* ca = std::get_if<P::ControllerAxisEvent>(&any))
    {
        if (g_padKeysOn) pad_axis(ca->device, ca->axis, ca->value);
        return;
    }
    if (const auto* l = std::get_if<P::AppLifecycleEvent>(&any))
    {
        if (g_background && l->kind == P::AppLifecycleKind::WillEnterBackground) g_background(true);
        if (g_background && l->kind == P::AppLifecycleKind::DidEnterForeground) g_background(false);
        return;
    }
}

// One CNA frame (drawing or not), then its events translated.
void pump(bool draw)
{
    if (!g_game || g_game->Ended()) return;
    {
        WaitScope wait;
        try
        {
            g_game->Pump(draw);
        }
        catch (const std::exception& e)
        {
            log_info((std::string("CNA: ") + e.what()).c_str());
        }
    }
    std::vector<P::PlatformEvent> events;
    g_capture->TakeEvents(events);
    for (const P::PlatformEvent& e : events) translate(e);
    if (g_game->Ended())
    {
        // CNA ended its game (the window was closed): the game hears WM_CLOSE, as from the SDL host.
        cna::RecordPresentCheck(g_game->PresentChecks(), g_game->PresentMismatches(), g_game->PresentFailure());
        push(Event{EventType::Quit});
    }
}

void sleep_ms(unsigned ms)
{
#ifdef __EMSCRIPTEN__
    emscripten_sleep(ms);   // yields to the browser (Asyncify, CNA's EmscriptenAsyncify link contract)
#else
    std::this_thread::sleep_for(std::chrono::milliseconds(ms));
#endif
}

#ifdef __EMSCRIPTEN__
// The next animation frame: the browser shows the canvas only once the program yields to it.
EM_ASYNC_JS(void, blupi_wait_animation_frame, (), {
    await new Promise(function(resolve) { requestAnimationFrame(function() { resolve(); }); });
});
#endif

void touch_overlay()
{
    if (!g_game) return;
    if (touch::mode() == touch::Mode::Off)
    {
        if (g_overlayShown)
        {
            g_game->SetOverlay({}, 0, 0);
            g_overlayShown = false;
        }
        return;
    }
    const int ow = g_game->OutputWidth(), oh = g_game->OutputHeight();
    if (ow <= 0 || oh <= 0) return;
    const cna::Rect r = g_game->FrameRect();
    // The frame (the 4:3 game frame, not the whole wide view) in output pixels.
    const float scale = g_viewWidth > 0 ? (float)r.w / (float)g_viewWidth : 1.0f;
    touch::FRect frame{(float)r.x + g_frameX * scale, (float)r.y, g_width * scale, (float)r.h};
    if (touch::draw(g_touchCanvas, ow, oh, frame))
    {
        g_game->SetOverlay(g_touchCanvas, ow, oh);
        g_overlayShown = true;
    }
}

// Android: CNA's log (stderr by default) to logcat, tag blupi-cna, from the first line on.
void install_log_sink()
{
#ifdef __ANDROID__
    static bool sink = false;
    if (sink) return;
    sink = true;
    CNA::Logger::SetSink([](CNA::LogLevel level, CNA::LogCategory, std::string_view message) {
        const int priority = level <= CNA::LogLevel::ERROR ? ANDROID_LOG_ERROR
                           : level == CNA::LogLevel::WARN ? ANDROID_LOG_WARN : ANDROID_LOG_INFO;
        __android_log_print(priority, "blupi-cna", "%.*s", (int)message.size(), message.data());
    });
#endif
}

std::string g_pasted;
int g_pasteFailure = 0;
void paste_arrived(const char* text, int failure = 0)
{
    g_pasted = text != nullptr ? text : "";
    g_pasteFailure = g_pasted.empty() ? (failure != 0 ? failure : 2) : 0;
    g_pending.push_back(Event{EventType::Paste});
}
}  // namespace

bool init(const char* title, int logicalWidth, int logicalHeight, const Options& options)
{
    install_log_sink();
    g_width = logicalWidth;
    g_height = logicalHeight;
    g_viewWidth = options.viewWidth > logicalWidth ? options.viewWidth : logicalWidth;
    g_frameX = (g_viewWidth - logicalWidth) / 2;
    g_headless = options.headless;
    g_autoWide = options.autoWide;
    g_integerScale = options.integerScale;
    if (g_headless) return true;

    const int scale = options.scale < 1 ? 1 : options.scale;
    const int windowWidth = g_autoWide ? (logicalHeight * 16 / 9 + 1) & ~1 : g_viewWidth;
    cna::GameConfig config;
    config.title = title;
    config.windowWidth = windowWidth * scale;
    config.windowHeight = logicalHeight * scale;
    config.fullscreen = options.fullscreen;
    config.touchScreen = g_touchControls;
    config.presentCheck = cna::Options().presentCheck;
    try
    {
        auto capture = std::make_unique<cna::CapturePlatform>(CNA::Platform::PlatformFactory::Create());
        g_capture = capture.get();
        g_game = std::make_unique<cna::PortGame>(std::move(capture), g_capture, config);
        g_game->onUpdate = [] { cna::AudioPump(); };
        g_game->SetView(g_viewWidth, g_height, g_frameScale);
        g_game->SetIntegerScale(g_integerScale);
        g_game->Pump(false);   // the first frame creates the window and the graphics device
    }
    catch (const std::exception& e)
    {
        std::fprintf(stderr, "CNA could not start (renderer %s): %s\n",
                     cna::Options().renderer.empty() ? "default" : cna::Options().renderer.c_str(), e.what());
        g_game.reset();
        g_capture = nullptr;
        return false;
    }
    log_info(("CNA renderer " + cna::ActiveRenderer() + " (available: " + cna::AvailableRenderers() + ")").c_str());
    update_auto_width();
    if (!text_input_on_demand()) XI::TextInputEXT::StartTextInput();
#ifdef __EMSCRIPTEN__
    // The page's text for request_paste (as host.cpp): the browser's own paste, and the clipboard read.
    EM_ASM({
        Module.blupiPaste = function(text) {
            if (typeof text !== 'string' || !text.length) { _blupi_host_paste_failed(2); return; }
            stringToUTF8(text, _blupi_host_paste_buffer(), $0);
            _blupi_host_pasted();
        };
        document.addEventListener('paste', function(event) {
            if (event.clipboardData) Module.blupiPaste(event.clipboardData.getData('text/plain'));
        });
        window.addEventListener('keydown', function(event) {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.key === 'v' || event.key === 'V'))
                event.stopImmediatePropagation();
        }, true);
    }, 1024);
#endif
    return true;
}

void shutdown()
{
    if (g_game)
    {
        cna::RecordPresentCheck(g_game->PresentChecks(), g_game->PresentMismatches(), g_game->PresentFailure());
        char text[120];
        snprintf(text, sizeof(text), "CNA: %ld frames handed over, %ld uploaded (the others unchanged)",
                 g_game->FramesSet(), g_game->FramesUploaded());
        log_debug(text);
        g_cursor.reset();
        g_cursorTexture.reset();
        g_game.reset();
    }
    g_capture = nullptr;
}

bool headless() { return g_headless; }

uint64_t now_ns()
{
    return (uint64_t)std::chrono::duration_cast<std::chrono::nanoseconds>(
               std::chrono::steady_clock::now().time_since_epoch()).count();
}

bool poll_event(Event& event)
{
    if (!g_pending.empty())
    {
        event = g_pending.front();
        g_pending.pop_front();
        return true;
    }
    if (g_headless || !g_game) return false;
    if (!g_pumped)
    {
        g_pumped = true;
        pump(false);
        if (!g_pending.empty()) return poll_event(event);
    }
    g_pumped = false;
    return false;
}

bool wait_event(Event& event, uint64_t timeoutNs)
{
    if (g_headless) return false;
    if (poll_event(event)) return true;
    const uint64_t deadline = now_ns() + timeoutNs;
    for (;;)
    {
        pump(false);
        if (!g_pending.empty())
        {
            event = g_pending.front();
            g_pending.pop_front();
            return true;
        }
        const uint64_t now = now_ns();
        if (now >= deadline || !g_game || g_game->Ended()) return false;
        // CNA has no blocking wait for events (IPlatform::PollEvents only), so the wait sleeps in slices
        // and runs a CNA frame after each. 10 ms keeps the audio queue (70 ms, audio_cna.cpp) fed and
        // a pressed key at most 10 ms late; the last frame runs at the deadline, so every event before
        // the next tick still reaches the game before that tick. Slices of 2 ms woke CNA 500 times a
        // second and cost more processor time than the presentation (cna_port/docs/STATUS.md).
        constexpr uint64_t k_sliceMs = 10;
        const uint64_t left = (deadline - now) / 1000000;
        WaitScope wait;
        sleep_ms(left > k_sliceMs ? (unsigned)k_sliceMs : (unsigned)(left == 0 ? 1 : left));
    }
}

void set_frame_scale(int scale)
{
    scale = scale < 1 ? 1 : scale > 4 ? 4 : scale;
    g_frameScale = scale;
    if (g_game) g_game->SetView(g_viewWidth, g_height, g_frameScale);
}

void present(const uint32_t* argb, int width)
{
    if (g_headless || !g_game || g_game->Ended()) return;
    if (width != g_viewWidth * g_frameScale) return;   // composed before a resize: the next one fits
    g_game->SetView(g_viewWidth, g_height, g_frameScale);
    g_game->SetIntegerScale(g_integerScale);
    g_game->SetFrame(argb, width, g_height * g_frameScale);
    touch_overlay();
    pump(true);
#ifdef __EMSCRIPTEN__
    blupi_wait_animation_frame();
#endif
}

bool presents_with_vsync() { return !g_headless && g_game && g_game->VSync(); }

void toggle_fullscreen() { set_fullscreen(!fullscreen()); }

void set_fullscreen(bool on)
{
    if (!g_game || g_touchControls) return;
    g_game->SetFullscreen(on);
}

bool fullscreen() { return g_game ? g_game->Fullscreen() : false; }

void set_integer_scale(bool on)
{
    g_integerScale = on;
    if (g_game) g_game->SetIntegerScale(on);
}

void set_auto_wide(bool on)
{
    g_autoWide = on;
    if (on) update_auto_width();
    else apply_view_width(g_width);
}

void set_view_width(int width)
{
    g_autoWide = false;
    apply_view_width(width);
}

int view_width() { return g_viewWidth; }

bool touch_screen() { return g_touchControls; }

void set_touch_mode(TouchMode mode)
{
    std::vector<touch::KeyChange> keys;
    touch::Mode m = mode == TouchMode::Play ? touch::Mode::Play
                  : mode == TouchMode::Editor ? touch::Mode::Editor : touch::Mode::Off;
    if (!g_touchControls || g_headless) m = touch::Mode::Off;
    touch::set_mode(m, keys);
    for (const touch::KeyChange& k : keys)
    {
        Event e{k.down ? EventType::KeyDown : EventType::KeyUp};
        e.key = k.vk;
        g_pending.push_back(e);
    }
}

void set_touch_editor_images(const std::vector<uint32_t> released[4], const std::vector<uint32_t> pressed[4], int size)
{
    touch::set_editor_images(released, pressed, size);
}

void set_gamepad_keys(const GamepadKeys* keys)
{
    if (keys == nullptr)
    {
        if (g_padKeysOn) pad_release_all(0, true);
        g_padKeysOn = false;
        return;
    }
    if (g_padKeysOn && (keys->south != g_padKeys.south || keys->east != g_padKeys.east ||
                        keys->west != g_padKeys.west || keys->north != g_padKeys.north ||
                        keys->start != g_padKeys.start || keys->back != g_padKeys.back ||
                        keys->leftShoulder != g_padKeys.leftShoulder ||
                        keys->rightShoulder != g_padKeys.rightShoulder || keys->arrows != g_padKeys.arrows))
    {
        pad_release_all(0, true);
    }
    g_padKeys = *keys;
    g_padKeysOn = true;
}

// Gamepads through XNA's GamePad (players One to Four, in the order the pads were connected), raw
// (no dead zone), as host.cpp read SDL's.
int gamepad_count()
{
    if (!g_game) return 0;
    int count = 0;
    for (int i = 0; i < 4; i++)
        if (XI::GamePad::GetState((X::PlayerIndex)i, XI::GamePadDeadZone::None).getIsConnectedProperty()) count = i + 1;
    return count;
}

bool gamepad_name(int index, char* name, int size)
{
    if (!g_game || index < 0 || index >= gamepad_count() || size <= 0) return false;
    std::string utf8 = "Gamepad";
    if (P::IPlatformGamepad* pads = g_capture->GetGamepad())
        if (index < pads->GetCount() && !pads->GetName(index).empty()) utf8 = pads->GetName(index);
    int n = 0;
    for (size_t i = 0; i < utf8.size() && n < size - 1;)
    {
        const int c = to_cp1252(next_utf8(utf8, i));
        if (c >= 0x20) name[n++] = (char)c;
    }
    name[n] = 0;
    return true;
}

bool gamepad_state(int index, int& x, int& y, unsigned& buttons)
{
    if (!g_game || index < 0 || index >= 4) return false;
    const XI::GamePadState s = XI::GamePad::GetState((X::PlayerIndex)index, XI::GamePadDeadZone::None);
    if (!s.getIsConnectedProperty()) return false;
    const X::Vector2& left = s.getThumbSticksProperty().getLeftProperty();
    x = (int)std::lround(std::clamp(left.X, -1.0f, 1.0f) * 32767.0f);
    y = (int)std::lround(std::clamp(-left.Y, -1.0f, 1.0f) * 32767.0f);   // XNA's Y points up
    const XI::GamePadDPad& dpad = s.getDPadProperty();
    if (dpad.getLeftProperty() == XI::ButtonState::Pressed) x = -32768;
    if (dpad.getRightProperty() == XI::ButtonState::Pressed) x = 32767;
    if (dpad.getUpProperty() == XI::ButtonState::Pressed) y = -32768;
    if (dpad.getDownProperty() == XI::ButtonState::Pressed) y = 32767;
    const XI::GamePadButtons& b = s.getButtonsProperty();
    buttons = 0;
    if (b.getAProperty() == XI::ButtonState::Pressed) buttons |= 1;
    if (b.getBProperty() == XI::ButtonState::Pressed) buttons |= 2;
    if (b.getXProperty() == XI::ButtonState::Pressed) buttons |= 4;
    if (b.getYProperty() == XI::ButtonState::Pressed) buttons |= 8;
    return true;
}

void set_frame_x(int x) { g_frameX = x; }

void get_mouse(int& x, int& y)
{
    if (g_headless || !g_game || g_mouseWX < 0)
    {
        x = g_width / 2;
        y = g_height / 2;
        return;
    }
    float lx = 0, ly = 0;
    g_game->WindowToLogical(g_mouseWX, g_mouseWY, lx, ly);
    x = (int)std::floor(lx) - g_frameX;
    y = (int)std::floor(ly);
}

void warp_mouse(int x, int y)
{
    if (g_headless || !g_game) return;
    P::IPlatformWindow* window = g_game->PlatformWindow();
    if (window == nullptr || !window->HasFocus()) return;
    float wx = 0, wy = 0;
    g_game->LogicalToWindow((float)(x + g_frameX) + 0.5f, (float)y + 0.5f, wx, wy);
    g_mouseWX = wx;
    g_mouseWY = wy;
    // XNA's Mouse.SetPosition takes back-buffer pixels (the back buffer is the window's pixel size).
    const float ppp = g_game->PixelsPerPoint();
    XI::Mouse::SetPosition((int)std::lround(wx * ppp), (int)std::lround(wy * ppp));
}

void show_system_cursor(bool show)
{
    if (g_headless) return;
    g_systemCursorWanted = show;
    update_cursor_visibility();
}

void set_game_cursor(GameCursor cursor)
{
    if (g_headless) return;
    g_gameCursorSet = true;
    g_gameCursor = cursor;
    apply_game_cursor();
}

void set_event_wait_hooks(void (*before)(), void (*after)())
{
    g_waitBefore = before;
    g_waitAfter = after;
}

void set_background_handler(void (*handler)(bool background)) { g_background = handler; }

void simulate_background(unsigned ms, bool bare)
{
    WaitScope wait;
    if (g_background && !bare) g_background(true);
    std::this_thread::sleep_for(std::chrono::milliseconds(ms));
    if (g_background && !bare) g_background(false);
}

void set_title(const char* title)
{
    if (g_game) g_game->getWindowProperty().setTitleProperty(title);
}

void message_box(const char* title, const char* text)
{
    log_info((std::string(title) + ": " + text).c_str());
    if (g_headless || g_capture == nullptr) return;
    if (P::IPlatformDialogs* dialogs = g_capture->GetDialogs())
    {
        try
        {
            dialogs->ShowMessageBox(P::MessageBoxSeverity::Error, title, text, g_game ? g_game->PlatformWindow() : nullptr);
        }
        catch (...)
        {
        }
    }
}

void room_created(const char* room, const char* server)
{
#ifdef __EMSCRIPTEN__
    EM_ASM({
        if (typeof Module.blupiRoomCreated === 'function') Module.blupiRoomCreated(UTF8ToString($0), UTF8ToString($1));
    }, room, server);
#else
    (void)room;
    (void)server;
#endif
}

void copy_text(const char* text)
{
    if (g_headless) return;
#ifdef __EMSCRIPTEN__
    EM_ASM({
        if (navigator.clipboard && navigator.clipboard.writeText)
            navigator.clipboard.writeText(UTF8ToString($0)).catch(function() {});
    }, text);
#else
    if (g_capture)
        if (P::IPlatformClipboard* clipboard = g_capture->GetClipboard()) clipboard->SetText(text);
#endif
}

void request_paste(bool fromKeys)
{
    if (g_headless) return;
#ifdef __EMSCRIPTEN__
    if (fromKeys) return;
    EM_ASM({
        if (!navigator.clipboard || !navigator.clipboard.readText) { _blupi_host_paste_failed(1); return; }
        navigator.clipboard.readText().then(function(text) { Module.blupiPaste(text); })
            .catch(function(e) { console.log('paste: the browser refused to read the clipboard: ' + e); _blupi_host_paste_failed(1); });
    });
#else
    (void)fromKeys;
    std::string text;
    if (g_capture)
        if (P::IPlatformClipboard* clipboard = g_capture->GetClipboard())
            if (clipboard->HasText()) text = clipboard->GetText();
    paste_arrived(text.c_str());
#endif
}

const std::string& pasted_text() { return g_pasted; }
int paste_failure() { return g_pasteFailure; }

bool control_held()
{
    if (g_headless || !g_game) return false;
    const XI::KeyboardState k = XI::Keyboard::GetState();
    return k.IsKeyDown(XI::Keys::LeftControl) || k.IsKeyDown(XI::Keys::RightControl) ||
           k.IsKeyDown(XI::Keys::LeftWindows) || k.IsKeyDown(XI::Keys::RightWindows);
}

bool shift_held()
{
    if (g_headless || !g_game) return false;
    const XI::KeyboardState k = XI::Keyboard::GetState();
    return k.IsKeyDown(XI::Keys::LeftShift) || k.IsKeyDown(XI::Keys::RightShift);
}

bool can_share()
{
    if (g_headless) return false;
#if defined(__EMSCRIPTEN__)
    return EM_ASM_INT({
        return typeof Module.blupiShareRoom === 'function' && !!navigator.share &&
               window.matchMedia('(pointer: coarse)').matches ? 1 : 0;
    }) != 0;
#else
    return false;   // [OPEN] Android's share sheet (the SDL3 port reaches it through SDL's JNI environment)
#endif
}

void share_room(const char* room, const char* server)
{
    if (g_headless) return;
#if defined(__EMSCRIPTEN__)
    EM_ASM({ Module.blupiShareRoom(UTF8ToString($0), UTF8ToString($1)); }, room, server);
#else
    (void)room;
    (void)server;
#endif
}

std::string base_path()
{
    if (g_capture)
        if (P::IPlatformFileSystem* fs = g_capture->GetFileSystem())
        {
            std::string p = fs->GetBasePath();
            if (!p.empty()) return p;
        }
    // Headless: the program's folder from its path.
    std::error_code ec;
    std::filesystem::path program = cna::Options().programPath;
#ifdef __linux__
    program = std::filesystem::read_symlink("/proc/self/exe", ec);
    if (ec) program = cna::Options().programPath;
#endif
    std::filesystem::path dir = std::filesystem::absolute(program, ec).parent_path();
    std::string s = dir.string();
    if (!s.empty() && s.back() != '/' && s.back() != '\\') s += '/';
    return s;
}

std::vector<std::string> data_dirs()
{
    std::vector<std::string> dirs;
    // Android: each activity passes --data with the folder its importer filled (cna_port/android), so
    // nothing is searched here.
#if BLUPI_CNA_IOS
    // iOS: the app's Documents folder, which the Files app and the Finder show (UIFileSharingEnabled,
    // cna_port/apple): the player copies their game folder into it.
    if (const char* home = std::getenv("HOME"))
    {
        const std::string documents = std::string(home) + "/Documents";
        dirs.push_back(documents);
        for (const std::string& sub : subdirectories(documents)) dirs.push_back(sub);
    }
#endif
    return dirs;
}

std::string choose_folder(const char* title, const char* text)
{
#if defined(__ANDROID__) || defined(__EMSCRIPTEN__) || BLUPI_CNA_IOS
    // Android imports the folder in its launcher, the web page in its loader, iOS through the Files app.
    (void)title;
    (void)text;
    return std::string();
#else
    if (g_headless || !g_capture) return std::string();
    P::IPlatformDialogs* dialogs = g_capture->GetDialogs();
    if (dialogs == nullptr) return std::string();
    int button = -1;
    try
    {
        button = dialogs->ShowMessageBoxWithButtons(P::MessageBoxSeverity::Information, title, text,
                                                    {"Choose folder...", "Quit"}, g_game->PlatformWindow());
    }
    catch (const std::exception& e)
    {
        log_info((std::string("message box: ") + e.what()).c_str());
        return std::string();
    }
    if (button != 0) return std::string();
    bool done = false;
    std::string chosen;
    try
    {
        dialogs->ShowOpenFolderDialog(
            [&](const std::vector<std::string>& paths) {
                if (!paths.empty()) chosen = paths[0];
                done = true;
            },
            std::string(), false, g_game->PlatformWindow());
    }
    catch (const std::exception& e)
    {
        log_info((std::string("folder dialog: ") + e.what()).c_str());
        return std::string();
    }
    // The answer arrives while CNA pumps its events: keep the window responsive meanwhile.
    while (!done && g_game && !g_game->Ended())
    {
        pump(false);
        sleep_ms(10);
    }
    // Events of the dialog's time are not the game's.
    g_pending.clear();
    return chosen;
#endif
}

std::vector<std::string> subdirectories(const std::string& dir)
{
    std::vector<std::string> dirs;
    std::error_code ec;
    for (const auto& entry : std::filesystem::directory_iterator(dir, ec))
        if (entry.is_directory(ec)) dirs.push_back(entry.path().string());
    return dirs;
}

void set_text_input(bool on)
{
    if (g_headless || !g_game) return;
    if (on == XI::TextInputEXT::IsTextInputActive()) return;
    if (on) XI::TextInputEXT::StartTextInput();
    else XI::TextInputEXT::StopTextInput();
}

bool text_input_on_demand() { return g_touchControls; }

std::string pref_path(const char* org, const char* app)
{
    if (g_capture)
        if (P::IPlatformFileSystem* fs = g_capture->GetFileSystem())
        {
            std::string p = fs->GetPreferencesPath(org, app);
            if (!p.empty()) return p;
        }
    // No CNA game (headless): the XDG data folder, as SDL_GetPrefPath.
    std::string base;
    if (const char* x = std::getenv("XDG_DATA_HOME")) base = x;
    else if (const char* h = std::getenv("HOME")) base = std::string(h) + "/.local/share";
    else if (const char* a = std::getenv("APPDATA")) base = a;
    std::filesystem::path p = std::filesystem::path(base) / org / app;
    std::error_code ec;
    std::filesystem::create_directories(p, ec);
    return p.string() + "/";
}

void log_debug(const char* text)
{
    if (g_verbose) CNA::Logger::Info(std::string("[debug] ") + text);
}

void log_info(const char* text) { CNA::Logger::Info(text); }

void set_verbose(bool verbose)
{
    g_verbose = verbose;
    install_log_sink();
}
}  // namespace blupi::host

namespace blupi::cna
{
bool LoadFile(const std::string& path, std::vector<uint8_t>& out)
{
    out.clear();
    if (blupi::host::g_capture)
        if (CNA::Platform::IPlatformFileSystem* fs = blupi::host::g_capture->GetFileSystem())
            if (fs->TryLoadFile(path, out)) return true;
    std::ifstream file(path, std::ios::binary);
    if (!file) return false;
    out.assign(std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>());
    return true;
}
}  // namespace blupi::cna

#ifdef __EMSCRIPTEN__
EM_JS_DEPS(blupi_host_paste, "$stringToUTF8");
extern "C" EMSCRIPTEN_KEEPALIVE char* blupi_host_paste_buffer()
{
    static char buffer[1024];
    return buffer;
}
extern "C" EMSCRIPTEN_KEEPALIVE void blupi_host_pasted()
{
    blupi::host::paste_arrived(blupi_host_paste_buffer());
}
extern "C" EMSCRIPTEN_KEEPALIVE void blupi_host_paste_failed(int failure)
{
    blupi::host::paste_arrived(nullptr, failure);
}
#endif
