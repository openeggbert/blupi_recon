// The CNA Game behind the CNA host (host_cna.cpp): it owns CNA's window, graphics device and audio,
// and shows the frames the port composes on the CPU.
//
// The SDL3 port's launcher (port/common/app/launcher.cpp) keeps owning the game loop, its 50 ms tick and
// its order of messages, exactly as with SDL. CNA is driven one frame at a time from the host calls
// with Game::RunFrameEXT() (CNAEXT): an event poll pumps a frame that does not draw; a present pumps a
// frame that uploads the composed frame into a texture and draws it. So the game's simulation never
// runs on CNA's update clock: one logical tick stays one Build, whatever CNA does.
//
// Presentation (cna_port/README.md, "Presentation"): the back buffer is the window's own pixel size
// (CNAEXT PresentationMode::NativeBackBuffer), and the frame -- the logical view, 640x480 or wider,
// at its frame scale (1 to 4 with higher-resolution images) -- is drawn into it as the SDL3 host draws
// it: letterboxed or by whole factors, nearest sampling, and for a non-whole enlargement first enlarged
// by the next whole factor and then reduced with linear filtering ("sharp" scaling).
#ifndef BLUPI_CNA_GAME_H
#define BLUPI_CNA_GAME_H

#include "capture_platform.h"

#include "CNA/Platform/IPlatformSurfacePresenter.hpp"

#include "Microsoft/Xna/Framework/Game.hpp"
#include "Microsoft/Xna/Framework/GameTime.hpp"
#include "Microsoft/Xna/Framework/GraphicsDeviceManager.hpp"
#include "Microsoft/Xna/Framework/Graphics/RenderTarget2D.hpp"
#include "Microsoft/Xna/Framework/Graphics/SpriteBatch.hpp"
#include "Microsoft/Xna/Framework/Graphics/Texture2D.hpp"

#include <cstdint>
#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace blupi::cna
{
struct Rect
{
    int x = 0, y = 0, w = 0, h = 0;
};

struct GameConfig
{
    std::string title;
    int windowWidth = 1280, windowHeight = 960;   // the first window size (points)
    bool fullscreen = false;
    bool touchScreen = false;   // Android, iOS: always full screen, landscape
    bool presentCheck = false;  // tests: read every presented frame back (cna_port/tests)
};

class PortGame;

// The graphics device manager, with one addition (XNA's protected OnPreparingDeviceSettings hook): the CPU
// renderer (SOFTWARE), which CNA keeps off-screen on a windowing platform, gets a window of its own.
// CNA's documented route -- that window as PresentationParameters.DeviceWindowHandle -- leaves the window
// black (cna_bugs.md CNA-1), so the port presents SOFTWARE's finished back buffer into the window itself,
// through the platform's public surface presenter (IPlatform::CreateSurfacePresenter).
class PortGraphics final : public Microsoft::Xna::Framework::GraphicsDeviceManager
{
public:
    explicit PortGraphics(PortGame* game);

protected:
    void OnPreparingDeviceSettings(System::Object* sender,
                                   Microsoft::Xna::Framework::PreparingDeviceSettingsEventArgs& args) override;

private:
    PortGame* owner_;
};

class PortGame final : public Microsoft::Xna::Framework::Game
{
public:
    // platform: the CapturePlatform (capture) as the Game's platform.
    PortGame(std::unique_ptr<CNA::Platform::IPlatform> platform, CapturePlatform* capture, const GameConfig& config);
    ~PortGame() override;

    CapturePlatform& Capture() { return *capture_; }
    // The window CNA created (owned by CNA), or nullptr for a windowless renderer.
    CNA::Platform::IPlatformWindow* PlatformWindow() const;
    // One CNA frame: events, Update and, with draw, Draw and Present. False once the game ended.
    bool Pump(bool draw);
    bool Ended() const { return ended_; }

    // The logical view (its width, 640 up to the widest widescreen view) and its frame scale.
    void SetView(int viewWidth, int height, int frameScale);
    void SetIntegerScale(bool on) { integerScale_ = on; }
    // The composed frame: 0xAARRGGBB, viewWidth*frameScale x height*frameScale, tightly packed.
    void SetFrame(const uint32_t* argb, int width, int height);
    // An overlay over the whole output (the touch controls), 0xAARRGGBB at output size; empty: none.
    void SetOverlay(const std::vector<uint32_t>& argb, int width, int height);

    // Output (back-buffer) pixels and the frame's rectangle in them, as of the last draw.
    int OutputWidth() const { return outputWidth_; }
    int OutputHeight() const { return outputHeight_; }
    Rect FrameRect() const;
    // Window points (event coordinates) to output pixels.
    float PixelsPerPoint() const;
    // Window points to logical view coordinates (fractional), and back.
    void WindowToLogical(float wx, float wy, float& lx, float& ly) const;
    void LogicalToWindow(float lx, float ly, float& wx, float& wy) const;

    void SetFullscreen(bool on);
    bool Fullscreen() const { return fullscreen_; }
    bool VSync() const;

    // Tests (--cna-present-check): presented frames compared with what was uploaded.
    long PresentChecks() const { return presentChecks_; }
    long PresentMismatches() const { return presentMismatches_; }
    std::string PresentFailure() const { return presentFailure_; }
    // Frames handed over by the host, and those of them uploaded (the others were unchanged).
    long FramesSet() const { return framesSet_; }
    long FramesUploaded() const { return framesUploaded_; }

    // Called once per CNA Update (the audio stream is fed there, cna_port/platform/audio_cna.cpp).
    std::function<void()> onUpdate;

    // PortGraphics: the window a CPU renderer presents into, made on first use.
    void PrepareDevice(Microsoft::Xna::Framework::Graphics::PresentationParameters& parameters);

protected:
    void Initialize() override;
    void LoadContent() override;
    void Update(Microsoft::Xna::Framework::GameTime& gameTime) override;
    bool BeginDraw() override;
    void Draw(const Microsoft::Xna::Framework::GameTime& gameTime) override;

private:
    void FollowWindowSize();
    void EnsureTexture(std::unique_ptr<Microsoft::Xna::Framework::Graphics::Texture2D>& texture, int width,
                       int height);
    Rect LogicalRect(int outW, int outH) const;
    void CheckPresented(const Rect& dest);

    CapturePlatform* capture_;
    GameConfig config_;
    std::unique_ptr<CNA::Platform::IPlatformWindow> cpuWindow_;   // SOFTWARE's window (PrepareDevice)
    std::unique_ptr<CNA::Platform::IPlatformSurfacePresenter> cpuPresenter_;
    std::vector<Microsoft::Xna::Framework::Color> cpuPixels_;
    std::vector<uint8_t> cpuRgba_;
    bool cpuVSync_ = false;
    void PresentCpu();
    PortGraphics graphics_;
    std::unique_ptr<Microsoft::Xna::Framework::Graphics::SpriteBatch> batch_;
    std::unique_ptr<Microsoft::Xna::Framework::Graphics::Texture2D> frame_, overlay_;
    std::unique_ptr<Microsoft::Xna::Framework::Graphics::RenderTarget2D> sharp_;
    std::vector<uint8_t> frameRgba_, overlayRgba_;
    std::vector<uint32_t> frameArgb_;   // the host's last frame, to recognise it when it comes again
    int frameW_ = 0, frameH_ = 0, overlayW_ = 0, overlayH_ = 0;
    bool frameDirty_ = false, overlayDirty_ = false, haveFrame_ = false;
    int uploadedForWidth_ = 0, uploadedForHeight_ = 0;   // the back buffer size at the last upload
    long framesSet_ = 0, framesUploaded_ = 0;
    int viewWidth_ = 640, viewHeight_ = 480, frameScale_ = 1;
    bool integerScale_ = false, fullscreen_ = false;
    int outputWidth_ = 0, outputHeight_ = 0;
    bool drawRequested_ = false, ended_ = false, initialized_ = false;
    long presentChecks_ = 0, presentMismatches_ = 0;
    std::string presentFailure_;
};
}  // namespace blupi::cna

#endif
