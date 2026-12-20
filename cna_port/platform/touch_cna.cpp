// CNA port derivative of port/common/platform/touch.cpp (see touch_cna.h). Layout, hit tests, key logic
// and colours are the SDL3 port's, verbatim; the drawing primitives (fill_circle, triangle, the pause
// bars, the pad images) rasterise into an ARGB canvas instead of SDL_RenderGeometry.

#include "touch_cna.h"

#include <algorithm>
#include <cmath>
#include <map>

namespace blupi::host::touch
{
namespace
{
// VK numbering, as the keyboard sends it (host_cna.cpp to_virtual_key).
enum Dir { LEFT, RIGHT, UP, DOWN, DIRS };
const int kDirKeys[DIRS] = { 0x25, 0x27, 0x26, 0x28 };
enum Button { JUMP, FIRE, PAUSE, BUTTONS, NONE = -1 };
const int kButtonKeys[BUTTONS] = { 0x11, 0x20, 0x1B };   // Ctrl, Space, Escape

// Joystick: how far from the centre (in base radii) a direction counts.
constexpr float kSideways = 0.30f;
constexpr float kVertical = 0.55f;

struct Circle
{
    float x, y, r;
};

struct Color4
{
    float r, g, b, a;
};

struct Layout
{
    Circle stick;               // joystick base
    Circle buttons[BUTTONS];
    float  stickZoneRight;      // a finger down left of this (and low enough) takes the joystick
};

Mode g_mode = Mode::Off;
FRect g_frame = {};             // the game frame, from the last draw
bool g_overlay = true;          // no room beside the frame
bool g_changed = true;          // something to draw again

std::map<uint64_t, Button> g_buttonFingers;
int g_buttonHeld[BUTTONS] = {};
uint64_t g_stickFinger = 0;
bool g_stickHeld = false;
float g_knobX = 0, g_knobY = 0; // knob offset from the centre, in base radii (clamped to 1)
bool g_dirHeld[DIRS] = {};

std::map<uint64_t, int> g_padFingers;       // finger -> Dir
int g_padHeld[DIRS] = {};
std::vector<uint32_t> g_padImages[2][DIRS]; // [pressed][dir]
int g_padImageSize = 0;

int g_lastW = 0, g_lastH = 0;
FRect g_lastFrame = {};

Layout layout(int w, int h)
{
    Layout l;
    const float m = h * 0.04f;
    const float left = g_frame.w > 0 ? g_frame.x : 0;
    const float right = g_frame.w > 0 ? w - (g_frame.x + g_frame.w) : 0;
    const float bar = left < right ? left : right;
    float s = (bar - 2 * m) / 4.6f;           // unit size
    g_overlay = s < h * 0.055f;
    if (g_overlay) s = h * 0.1f;
    if (s > h * 0.13f) s = h * 0.13f;

    const float stickR = 2.0f * s;
    const float cx = g_overlay ? m + stickR * 1.1f : left / 2;
    l.stick = { cx, h - m - stickR * 1.15f, stickR };
    l.stickZoneRight = g_overlay ? cx + stickR * 1.5f : left;

    const float rx = g_overlay ? w - m - 1.4f * s : w - right / 2;
    l.buttons[JUMP]  = { rx, h - m - 1.4f * s, s * 1.3f };
    l.buttons[FIRE]  = { rx, h - m - 4.3f * s, s };
    l.buttons[PAUSE] = { rx, m + 0.7f * s, s * 0.6f };
    return l;
}

Button hit_button(const Layout& l, float x, float y)
{
    Button best = NONE;
    float bestD = 0;
    for (int i = 0; i < BUTTONS; i++)
    {
        const Circle& c = l.buttons[i];
        float d = std::hypot(x - c.x, y - c.y) / c.r;
        if (d <= 1.3f && (best == NONE || d < bestD)) { best = (Button)i; bestD = d; }
    }
    return best;
}

struct Pad
{
    FRect rects[DIRS];
};

Pad pad_layout(int w, int h)
{
    const float m = h * 0.04f;
    const float right = g_frame.w > 0 ? w - (g_frame.x + g_frame.w) : 0;
    float unit = (right - 2 * m) / 3.1f;
    const bool overlay = unit < h * 0.08f;
    if (overlay) unit = h * 0.12f;
    if (unit > h * 0.2f) unit = h * 0.2f;
    float b = unit >= 80 ? 40.0f * std::floor(unit / 40.0f) : unit;   // button side
    const float gap = b * 0.05f;
    const float cx = overlay ? w - m - 1.5f * b - gap : w - right / 2;
    const float cy = h - m - 1.5f * b - gap;
    Pad p;
    p.rects[LEFT]  = { cx - 1.5f * b - gap, cy - 0.5f * b, b, b };
    p.rects[RIGHT] = { cx + 0.5f * b + gap, cy - 0.5f * b, b, b };
    p.rects[UP]    = { cx - 0.5f * b, cy - 1.5f * b - gap, b, b };
    p.rects[DOWN]  = { cx - 0.5f * b, cy + 0.5f * b + gap, b, b };
    return p;
}

int hit_pad(const Pad& p, float x, float y)
{
    for (int d = 0; d < DIRS; d++)
    {
        const FRect& r = p.rects[d];
        const float g = r.w * 0.1f;
        if (x >= r.x - g && x < r.x + r.w + g && y >= r.y - g && y < r.y + r.h + g) return d;
    }
    return -1;
}

void pad_press(int d, std::vector<KeyChange>& keys)
{
    if (d >= 0 && g_padHeld[d]++ == 0) keys.push_back({ kDirKeys[d], true });
}

void pad_release(int d, std::vector<KeyChange>& keys)
{
    if (d >= 0 && g_padHeld[d] > 0 && --g_padHeld[d] == 0) keys.push_back({ kDirKeys[d], false });
}

void release_pad(std::vector<KeyChange>& keys)
{
    for (int d = 0; d < DIRS; d++)
    {
        if (g_padHeld[d] > 0) keys.push_back({ kDirKeys[d], false });
        g_padHeld[d] = 0;
    }
    g_padFingers.clear();
}

bool in_stick_zone(const Layout& l, float x, float y, int h)
{
    if (std::hypot(x - l.stick.x, y - l.stick.y) <= l.stick.r * 1.5f) return true;
    return x < l.stickZoneRight && y > h * 0.3f;
}

void set_dir(int d, bool on, std::vector<KeyChange>& keys)
{
    if (g_dirHeld[d] == on) return;
    g_dirHeld[d] = on;
    keys.push_back({ kDirKeys[d], on });
}

void update_stick(const Layout& l, float x, float y, std::vector<KeyChange>& keys)
{
    float dx = (x - l.stick.x) / l.stick.r, dy = (y - l.stick.y) / l.stick.r;
    const float len = std::hypot(dx, dy);
    if (len > 1.0f) { dx /= len; dy /= len; }
    g_knobX = dx;
    g_knobY = dy;
    set_dir(LEFT, dx < -kSideways, keys);
    set_dir(RIGHT, dx > kSideways, keys);
    set_dir(UP, dy < -kVertical, keys);
    set_dir(DOWN, dy > kVertical, keys);
}

void release_stick(std::vector<KeyChange>& keys)
{
    for (int d = 0; d < DIRS; d++) set_dir(d, false, keys);
    g_stickHeld = false;
    g_knobX = g_knobY = 0;
}

// --- The canvas (0xAARRGGBB, non-premultiplied, "over" blending) ----------------------------------------
std::vector<uint32_t>* g_canvas = nullptr;
int g_cw = 0, g_ch = 0;

void blend(int x, int y, const Color4& c, float coverage)
{
    if (x < 0 || y < 0 || x >= g_cw || y >= g_ch) return;
    const float a = c.a * coverage;
    if (a <= 0.0f) return;
    uint32_t& p = (*g_canvas)[(size_t)y * g_cw + x];
    const float da = (float)(p >> 24) / 255.0f;
    const float oa = a + da * (1.0f - a);
    auto channel = [&](int shift, float src) {
        const float d = (float)((p >> shift) & 0xFF) / 255.0f;
        const float o = oa > 0 ? (src * a + d * da * (1.0f - a)) / oa : 0.0f;
        return (uint32_t)std::lround(std::clamp(o, 0.0f, 1.0f) * 255.0f);
    };
    p = ((uint32_t)std::lround(oa * 255.0f) << 24) | (channel(16, c.r) << 16) | (channel(8, c.g) << 8) | channel(0, c.b);
}

void fill_circle(const Circle& c, const Color4& color)
{
    const int x0 = (int)std::floor(c.x - c.r - 1), x1 = (int)std::ceil(c.x + c.r + 1);
    const int y0 = (int)std::floor(c.y - c.r - 1), y1 = (int)std::ceil(c.y + c.r + 1);
    for (int y = std::max(y0, 0); y <= std::min(y1, g_ch - 1); y++)
        for (int x = std::max(x0, 0); x <= std::min(x1, g_cw - 1); x++)
        {
            const float d = std::hypot(x + 0.5f - c.x, y + 0.5f - c.y);
            const float coverage = std::clamp(c.r - d + 0.5f, 0.0f, 1.0f);   // a soft one-pixel edge
            if (coverage > 0) blend(x, y, color, coverage);
        }
}

void triangle(float x0, float y0, float x1, float y1, float x2, float y2, const Color4& color)
{
    const int minX = (int)std::floor(std::min({x0, x1, x2})), maxX = (int)std::ceil(std::max({x0, x1, x2}));
    const int minY = (int)std::floor(std::min({y0, y1, y2})), maxY = (int)std::ceil(std::max({y0, y1, y2}));
    const float area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area == 0) return;
    for (int y = std::max(minY, 0); y <= std::min(maxY, g_ch - 1); y++)
        for (int x = std::max(minX, 0); x <= std::min(maxX, g_cw - 1); x++)
        {
            const float px = x + 0.5f, py = y + 0.5f;
            const float w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
            const float w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
            const float w2 = 1.0f - w0 - w1;
            if (w0 >= 0 && w1 >= 0 && w2 >= 0) blend(x, y, color, 1.0f);
        }
}

void fill_rect(const FRect& r, const Color4& color)
{
    for (int y = std::max((int)std::lround(r.y), 0); y < std::min((int)std::lround(r.y + r.h), g_ch); y++)
        for (int x = std::max((int)std::lround(r.x), 0); x < std::min((int)std::lround(r.x + r.w), g_cw); x++)
            blend(x, y, color, 1.0f);
}

void arrow(float x, float y, float size, float dx, float dy, const Color4& color)
{
    const float px = -dy, py = dx;
    triangle(x + dx * size, y + dy * size,
             x - dx * size * 0.6f + px * size * 0.8f, y - dy * size * 0.6f + py * size * 0.8f,
             x - dx * size * 0.6f - px * size * 0.8f, y - dy * size * 0.6f - py * size * 0.8f, color);
}

// A game sprite (size x size) into a rectangle, nearest sampling, its own alpha.
void image(const std::vector<uint32_t>& img, int size, const FRect& r)
{
    const int x0 = (int)std::lround(r.x), y0 = (int)std::lround(r.y);
    const int w = (int)std::lround(r.w), h = (int)std::lround(r.h);
    if (w <= 0 || h <= 0) return;
    for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++)
        {
            const uint32_t s = img[(size_t)(y * size / h) * size + (size_t)(x * size / w)];
            const Color4 c{ ((s >> 16) & 0xFF) / 255.0f, ((s >> 8) & 0xFF) / 255.0f, (s & 0xFF) / 255.0f,
                            (s >> 24) / 255.0f };
            blend(x0 + x, y0 + y, c, 1.0f);
        }
}

void draw_pad(int w, int h)
{
    const Pad p = pad_layout(w, h);
    for (int d = 0; d < DIRS; d++)
    {
        const bool down = g_padHeld[d] > 0;
        const std::vector<uint32_t>& img = g_padImages[down ? 1 : 0][d];
        if (g_padImageSize > 0 && img.size() == (size_t)g_padImageSize * g_padImageSize)
        {
            image(img, g_padImageSize, p.rects[d]);
            continue;
        }
        const FRect& r = p.rects[d];
        fill_circle(Circle{ r.x + r.w / 2, r.y + r.h / 2, r.w / 2 }, Color4{ 1, 1, 1, down ? 0.45f : 0.22f });
        const float dx = d == LEFT ? -1.0f : d == RIGHT ? 1.0f : 0.0f;
        const float dy = d == UP ? -1.0f : d == DOWN ? 1.0f : 0.0f;
        arrow(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.25f, dx, dy, Color4{ 1, 1, 1, 0.8f });
    }
}
}  // namespace

void set_mode(Mode mode, std::vector<KeyChange>& keys)
{
    if (mode == g_mode) return;
    g_mode = mode;
    g_changed = true;
    release_stick(keys);
    for (int i = 0; i < BUTTONS; i++)
    {
        if (g_buttonHeld[i] > 0) keys.push_back({ kButtonKeys[i], false });
        g_buttonHeld[i] = 0;
    }
    g_buttonFingers.clear();
    release_pad(keys);
}

Mode mode()
{
    return g_mode;
}

void set_editor_images(const std::vector<uint32_t> released[4], const std::vector<uint32_t> pressed[4], int size)
{
    for (int d = 0; d < DIRS; d++)
    {
        g_padImages[0][d] = released[d];
        g_padImages[1][d] = pressed[d];
    }
    g_padImageSize = size;
    g_changed = true;
}

bool finger(int type, uint64_t id, float x, float y, int w, int h, std::vector<KeyChange>& keys)
{
    const size_t before = keys.size();
    const float knobX = g_knobX, knobY = g_knobY;
    bool owned = false;
    if (g_mode == Mode::Editor)
    {
        const Pad p = pad_layout(w, h);
        auto it = g_padFingers.find(id);
        if (type == 0)
        {
            const int d = hit_pad(p, x, y);
            if (d >= 0)
            {
                g_padFingers[id] = d;
                pad_press(d, keys);
                owned = true;
            }
        }
        else if (it != g_padFingers.end())
        {
            if (type == 2)
            {
                pad_release(it->second, keys);
                g_padFingers.erase(it);
            }
            else
            {
                const int d = hit_pad(p, x, y);
                if (d >= 0 && d != it->second)
                {
                    pad_release(it->second, keys);
                    pad_press(d, keys);
                    it->second = d;
                }
            }
            owned = true;
        }
    }
    else
    {
        const Layout l = layout(w, h);
        if (type == 0)
        {
            if (g_mode == Mode::Play)
            {
                Button b = hit_button(l, x, y);
                if (b != NONE)
                {
                    g_buttonFingers[id] = b;
                    if (g_buttonHeld[b]++ == 0) keys.push_back({ kButtonKeys[b], true });
                    owned = true;
                }
                else if (!g_stickHeld && in_stick_zone(l, x, y, h))
                {
                    g_stickHeld = true;
                    g_stickFinger = id;
                    update_stick(l, x, y, keys);
                    owned = true;
                }
            }
        }
        else if (g_stickHeld && id == g_stickFinger)
        {
            if (type == 2) release_stick(keys);
            else update_stick(l, x, y, keys);
            owned = true;
        }
        else
        {
            auto it = g_buttonFingers.find(id);
            if (it != g_buttonFingers.end())
            {
                if (type == 2)
                {
                    if (g_buttonHeld[it->second] > 0 && --g_buttonHeld[it->second] == 0)
                        keys.push_back({ kButtonKeys[it->second], false });
                    g_buttonFingers.erase(it);
                }
                owned = true;
            }
        }
    }
    if (keys.size() != before || knobX != g_knobX || knobY != g_knobY || (owned && type != 1)) g_changed = true;
    return owned;
}

bool draw(std::vector<uint32_t>& canvas, int w, int h, const FRect& frame)
{
    if (!g_changed && w == g_lastW && h == g_lastH && frame.x == g_lastFrame.x && frame.y == g_lastFrame.y &&
        frame.w == g_lastFrame.w && frame.h == g_lastFrame.h)
        return false;
    g_changed = false;
    g_lastW = w;
    g_lastH = h;
    g_lastFrame = frame;
    g_frame = frame;
    canvas.assign((size_t)w * h, 0u);
    g_canvas = &canvas;
    g_cw = w;
    g_ch = h;
    if (g_mode == Mode::Editor)
    {
        draw_pad(w, h);
        return true;
    }
    if (g_mode != Mode::Play) return true;
    const Layout l = layout(w, h);
    const float dim = g_overlay ? 0.6f : 1.0f;   // lighter over the game itself

    const Circle& s = l.stick;
    fill_circle(s, Color4{ 1, 1, 1, 0.16f * dim });
    const float a = s.r * 0.12f, off = s.r * 0.78f;
    const Color4 lit{ 1, 1, 1, 0.9f * dim }, unlit{ 1, 1, 1, 0.45f * dim };
    arrow(s.x - off, s.y, a, -1, 0, g_dirHeld[LEFT] ? lit : unlit);
    arrow(s.x + off, s.y, a, 1, 0, g_dirHeld[RIGHT] ? lit : unlit);
    arrow(s.x, s.y - off, a, 0, -1, g_dirHeld[UP] ? lit : unlit);
    arrow(s.x, s.y + off, a, 0, 1, g_dirHeld[DOWN] ? lit : unlit);
    const Circle knob{ s.x + g_knobX * s.r * 0.55f, s.y + g_knobY * s.r * 0.55f, s.r * 0.42f };
    fill_circle(knob, Color4{ 1, 1, 1, (g_stickHeld ? 0.55f : 0.35f) * dim });

    for (int i = 0; i < BUTTONS; i++)
    {
        const Circle& c = l.buttons[i];
        const bool down = g_buttonHeld[i] > 0;
        fill_circle(c, Color4{ 1, 1, 1, (down ? 0.45f : 0.22f) * dim });
        const Color4 mark{ 1, 1, 1, (down ? 0.95f : 0.7f) * dim };
        switch (i)
        {
        case JUMP:
            arrow(c.x, c.y + c.r * 0.12f, c.r * 0.38f, 0, -1, mark);
            arrow(c.x, c.y - c.r * 0.3f, c.r * 0.38f, 0, -1, mark);
            break;
        case FIRE:
            fill_circle(Circle{ c.x, c.y, c.r * 0.35f }, mark);
            break;
        case PAUSE:
        {
            const float bw = c.r * 0.22f, bh = c.r * 0.9f;
            fill_rect(FRect{ c.x - bw * 1.6f, c.y - bh / 2, bw, bh }, mark);
            fill_rect(FRect{ c.x + bw * 0.6f, c.y - bh / 2, bw, bh }, mark);
            break;
        }
        }
    }
    return true;
}
}  // namespace blupi::host::touch
