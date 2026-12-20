// platform/touch_cna.h: the touch controls' keys (the SDL3 port's logic) and their canvas.
#include "touch_cna.h"

#include <cstdio>
#include <vector>

using namespace blupi::host::touch;

static int g_failures = 0;
#define CHECK(c) do { if (!(c)) { std::printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); g_failures++; } } while (0)

static bool has(const std::vector<KeyChange>& keys, int vk, bool down)
{
    for (const KeyChange& k : keys)
        if (k.vk == vk && k.down == down) return true;
    return false;
}

int main()
{
    const int w = 2400, h = 1080;   // a phone in landscape; the 4:3 frame letterboxed in the middle
    const FRect frame{480, 0, 1440, 1080};
    std::vector<uint32_t> canvas;
    std::vector<KeyChange> keys;
    set_mode(Mode::Play, keys);
    CHECK(draw(canvas, w, h, frame));                   // the controls appear
    CHECK(canvas.size() == (size_t)w * h);
    CHECK(!draw(canvas, w, h, frame));                  // nothing changed: nothing to draw
    // Jump: the lowest button on the right.
    keys.clear();
    bool owned = false;
    for (int y = h - 1; y > h / 2 && !owned; y -= 8) owned = finger(0, 7, w - 240.0f, (float)y, w, h, keys);
    CHECK(owned && has(keys, 0x11, true));
    keys.clear();
    CHECK(finger(2, 7, 0, 0, w, h, keys) && has(keys, 0x11, false));
    // The joystick: a finger down in the left bar, pushed right, holds the right arrow.
    keys.clear();
    CHECK(finger(0, 9, 240.0f, h * 0.7f, w, h, keys));
    keys.clear();
    finger(1, 9, 470.0f, h * 0.7f, w, h, keys);
    CHECK(draw(canvas, w, h, frame));                   // the knob moved
    finger(1, 9, 900.0f, 0, w, h, keys);
    keys.clear();
    CHECK(finger(2, 9, 0, 0, w, h, keys));
    // A finger over the frame is not the controls' (it is the mouse).
    keys.clear();
    CHECK(!finger(0, 11, 1200.0f, 500.0f, w, h, keys) && keys.empty());
    // Leaving play releases everything.
    keys.clear();
    finger(0, 12, 240.0f, h * 0.7f, w, h, keys);
    finger(1, 12, 40.0f, h * 0.7f, w, h, keys);
    CHECK(has(keys, 0x25, true));
    keys.clear();
    set_mode(Mode::Off, keys);
    CHECK(has(keys, 0x25, false));
    std::printf("%s\n", g_failures ? "FAILED" : "touch: all checks passed");
    return g_failures ? 1 : 0;
}
