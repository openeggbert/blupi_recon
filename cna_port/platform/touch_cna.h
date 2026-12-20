// CNA port derivative of port/common/platform/touch.h (the SDL3 port's on-screen touch controls).
//
// Play: a joystick (left) and jump, fire and pause buttons (right), drawn over the presented frame, in
// the bars beside the 4:3 frame where there are any. The joystick holds the arrow keys its knob points
// to (up to two, for diagonals); a button holds its key. Editor: a pad of four game-style arrow buttons
// (bottom right) holds the arrow keys, which scroll the editor's view. They are the keyboard's keys (plain
// VK numbers): the game's own key handling sees no difference. Presentation and input only.
//
// The same layout, hit tests and key logic as the SDL3 port's; instead of SDL_Renderer geometry the
// controls are drawn into an 0xAARRGGBB canvas the CNA host shows over the frame (cna_game.h SetOverlay).
#ifndef BLUPI_CNA_TOUCH_H
#define BLUPI_CNA_TOUCH_H

#include <cstdint>
#include <vector>

namespace blupi::host::touch
{
struct KeyChange
{
    int  vk;     // VK numbering (arrows 0x25-0x28, jump = Ctrl 0x11, fire = Space 0x20, pause = Escape 0x1B)
    bool down;
};

struct FRect
{
    float x = 0, y = 0, w = 0, h = 0;
};

enum class Mode { Off, Play, Editor };

// Shown and used only in a mode; changing it releases held keys.
void set_mode(Mode mode, std::vector<KeyChange>& keys);
Mode mode();

// Images of the editor pad's buttons (left, right, up, down), released and pressed: size x size,
// 0xAARRGGBB. Without them the pad is drawn plainly.
void set_editor_images(const std::vector<uint32_t> released[4], const std::vector<uint32_t> pressed[4], int size);

// A finger event in output pixels (w x h: the output size). Returns true when a control owns the finger;
// the keys it pressed or released are appended. type: 0 down, 1 motion, 2 up.
bool finger(int type, uint64_t id, float x, float y, int w, int h, std::vector<KeyChange>& keys);

// Draws the controls into `canvas` (w x h, output pixels; cleared first) for the frame at `frame`.
// Returns false, leaving the canvas as it is, when nothing changed since the previous draw.
bool draw(std::vector<uint32_t>& canvas, int w, int h, const FRect& frame);
}  // namespace blupi::host::touch

#endif
