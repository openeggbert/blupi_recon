// See cna_game.h.
#include "cna_game.h"
#include "frame_convert.h"

#include "CNA/GraphicsRendererSelection.hpp"
#include "CNA/GraphicsRendererType.hpp"
#include "Microsoft/Xna/Framework/Color.hpp"
#include "Microsoft/Xna/Framework/GameWindow.hpp"
#include "Microsoft/Xna/Framework/Rectangle.hpp"
#include "Microsoft/Xna/Framework/Graphics/BlendState.hpp"
#include "Microsoft/Xna/Framework/Graphics/GraphicsDevice.hpp"
#include "Microsoft/Xna/Framework/Graphics/GraphicsProfile.hpp"
#include "Microsoft/Xna/Framework/Graphics/PresentationParameters.hpp"
#include "Microsoft/Xna/Framework/Graphics/SamplerState.hpp"
#include "Microsoft/Xna/Framework/Graphics/SpriteSortMode.hpp"
#include "Microsoft/Xna/Framework/PreparingDeviceSettingsEventArgs.hpp"
#include "Microsoft/Xna/Framework/GraphicsDeviceInformation.hpp"
#include "Microsoft/Xna/Framework/Input/TextInputEXT.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>

namespace blupi::cna
{
using namespace Microsoft::Xna::Framework;
using namespace Microsoft::Xna::Framework::Graphics;

namespace
{
bool HasPixels(CNA::GraphicsRendererType type)
{
    return type != CNA::GraphicsRendererType::Headless && type != CNA::GraphicsRendererType::Stub;
}
}  // namespace

PortGraphics::PortGraphics(PortGame* game) : GraphicsDeviceManager(game), owner_(game) {}

void PortGraphics::OnPreparingDeviceSettings(System::Object* sender, PreparingDeviceSettingsEventArgs& args)
{
    owner_->PrepareDevice(args.getGraphicsDeviceInformationProperty().getPresentationParametersProperty());
    GraphicsDeviceManager::OnPreparingDeviceSettings(sender, args);
}

void PortGame::PrepareDevice(PresentationParameters& parameters)
{
    (void)parameters;   // not DeviceWindowHandle: cna_bugs.md CNA-1
    if (CNA::GraphicsRendererSelection::GetSelected() != CNA::GraphicsRendererType::Software) return;
    if (!capture_->Supports(CNA::Platform::PlatformCapability::NativeWindowHandle)) return;
    if (cpuWindow_) return;
    CNA::Platform::WindowDescription description;
    description.title = config_.title;
    description.width = config_.windowWidth;
    description.height = config_.windowHeight;
    description.resizable = !config_.touchScreen;
    description.minimumWidth = 320;
    description.minimumHeight = 240;
    cpuWindow_ = capture_->CreateWindow(description);
    if (!cpuWindow_) return;
    try
    {
        cpuPresenter_ = capture_->CreateSurfacePresenter(*cpuWindow_);
        cpuPresenter_->SetScaleMode(CNA::Platform::PresentScaleMode::None, CNA::Platform::PresentFilter::Nearest);
        cpuVSync_ = cpuPresenter_->SetVSync(true);
    }
    catch (const std::exception& e)
    {
        std::fprintf(stderr, "SOFTWARE: no surface presenter for its window: %s\n", e.what());
        cpuPresenter_.reset();
    }
    // Typed text goes to this window (the Game's own window does not exist).
    Microsoft::Xna::Framework::Input::TextInputEXT::setWindowHandleProperty(cpuWindow_->GetWindowHandle());
}

// SOFTWARE: its finished back buffer (read back; HiDef) into its window.
void PortGame::PresentCpu()
{
    if (!cpuPresenter_ || outputWidth_ <= 0 || outputHeight_ <= 0) return;
    cpuPixels_.resize((size_t)outputWidth_ * (size_t)outputHeight_);
    try
    {
        getGraphicsDeviceProperty().GetBackBufferData(cpuPixels_.data(), (int)cpuPixels_.size());
        // CNA's Color is not a 4-byte value (it implements XNA's packed-vector interfaces): its bytes.
        cpuRgba_.resize(cpuPixels_.size() * 4);
        for (size_t i = 0; i < cpuPixels_.size(); i++)
        {
            const Color& c = cpuPixels_[i];
            cpuRgba_[i * 4] = c.getRProperty();
            cpuRgba_[i * 4 + 1] = c.getGProperty();
            cpuRgba_[i * 4 + 2] = c.getBProperty();
            cpuRgba_[i * 4 + 3] = 255;
        }
        CNA::Platform::SurfaceFrame frame;
        frame.pixels = cpuRgba_.data();
        frame.width = outputWidth_;
        frame.height = outputHeight_;
        frame.strideBytes = outputWidth_ * 4;
        cpuPresenter_->Present(frame);
    }
    catch (const std::exception& e)
    {
        static bool logged = false;
        if (!logged) std::fprintf(stderr, "SOFTWARE: presenting its frame failed: %s\n", e.what());
        logged = true;
    }
}

PortGame::PortGame(std::unique_ptr<CNA::Platform::IPlatform> platform, CapturePlatform* capture,
                   const GameConfig& config)
    : Game(std::move(platform)), capture_(capture), config_(config), graphics_(this)
{
    // The game's own clock is the launcher's 50 ms tick; CNA's frames only carry events and presents.
    setIsFixedTimeStepProperty(false);
    setIsMouseVisibleProperty(true);
    graphics_.setPreferredBackBufferWidthProperty(config.windowWidth);
    graphics_.setPreferredBackBufferHeightProperty(config.windowHeight);
    graphics_.setPreferredPresentationModeProperty(PresentationMode::NativeBackBuffer);
    graphics_.setSynchronizeWithVerticalRetraceProperty(true);
    // Back-buffer readback (tests) is HiDef only.
    if (config.presentCheck || CNA::GraphicsRendererSelection::GetSelected() == CNA::GraphicsRendererType::Software)
        graphics_.setGraphicsProfileProperty(GraphicsProfile::HiDef);
    fullscreen_ = config.fullscreen || config.touchScreen;
    if (config.touchScreen) graphics_.setIsFullScreenProperty(true);
}

PortGame::~PortGame()
{
    // SOFTWARE's window outlives the device CNA attached to it (the device is released with the Game
    // after this body): it is left to the platform's shutdown.
    cpuPresenter_.reset();
    (void)cpuWindow_.release();
}

CNA::Platform::IPlatformWindow* PortGame::PlatformWindow() const { return capture_->Window(); }

bool PortGame::Pump(bool draw)
{
    if (ended_) return false;
    drawRequested_ = draw;
    bool running = true;
    try
    {
        running = RunFrameEXT();
    }
    catch (...)
    {
        drawRequested_ = false;
        ended_ = true;
        throw;
    }
    drawRequested_ = false;
    if (!running) ended_ = true;
    return running;
}

void PortGame::Initialize()
{
    Game::Initialize();
    getWindowProperty().setTitleProperty(config_.title);
    getWindowProperty().setAllowUserResizingProperty(!config_.touchScreen);
    if (fullscreen_ && !config_.touchScreen) SetFullscreen(true);
    initialized_ = true;
}

void PortGame::LoadContent()
{
    Game::LoadContent();
    batch_ = std::make_unique<SpriteBatch>(getGraphicsDeviceProperty());
}

void PortGame::Update(GameTime& gameTime)
{
    FollowWindowSize();
    Game::Update(gameTime);   // FrameworkDispatcher: audio buffer events
    if (onUpdate) onUpdate();
}

bool PortGame::BeginDraw()
{
    return drawRequested_ && Game::BeginDraw();
}

// The back buffer follows the window's pixel size, so the frame can be scaled here, the way the SDL3
// host scales it, whatever the renderer would do with a back buffer of another size.
void PortGame::FollowWindowSize()
{
    CNA::Platform::IPlatformWindow* window = PlatformWindow();
    if (window == nullptr) return;
    const CNA::Platform::WindowSize size = window->GetPixelSize();
    if (size.width <= 0 || size.height <= 0) return;
    if (size.width == graphics_.getPreferredBackBufferWidthProperty() &&
        size.height == graphics_.getPreferredBackBufferHeightProperty())
        return;
    graphics_.setPreferredBackBufferWidthProperty(size.width);
    graphics_.setPreferredBackBufferHeightProperty(size.height);
    graphics_.ApplyChanges();
}

void PortGame::SetView(int viewWidth, int height, int frameScale)
{
    viewWidth_ = viewWidth;
    viewHeight_ = height;
    frameScale_ = frameScale < 1 ? 1 : frameScale;
}

void PortGame::SetFrame(const uint32_t* argb, int width, int height)
{
    const size_t count = (size_t)width * (size_t)height;
    framesSet_++;
    // The host presents at the display rate, but the game changes its frame 20 times a second (more
    // often only with smooth motion or a moving cursor): a frame equal to the last one keeps the texture
    // already uploaded, neither converted nor uploaded again.
    if (haveFrame_ && width == frameW_ && height == frameH_ && frameArgb_.size() == count &&
        std::memcmp(frameArgb_.data(), argb, count * sizeof(uint32_t)) == 0)
        return;
    frameArgb_.assign(argb, argb + count);
    frameRgba_.resize(count * 4);
    ArgbToRgba(argb, frameRgba_.data(), count);
    frameW_ = width;
    frameH_ = height;
    frameDirty_ = true;
    haveFrame_ = true;
}

void PortGame::SetOverlay(const std::vector<uint32_t>& argb, int width, int height)
{
    if (argb.empty() || width <= 0 || height <= 0)
    {
        overlayW_ = overlayH_ = 0;
        overlayRgba_.clear();
        return;
    }
    overlayRgba_.resize(argb.size() * 4);
    ArgbToRgba(argb.data(), overlayRgba_.data(), argb.size());
    overlayW_ = width;
    overlayH_ = height;
    overlayDirty_ = true;
}

void PortGame::EnsureTexture(std::unique_ptr<Texture2D>& texture, int width, int height)
{
    if (texture && texture->getWidthProperty() == width && texture->getHeightProperty() == height) return;
    getGraphicsDeviceProperty().getTexturesProperty()(0, nullptr);
    texture.reset();
    texture = std::make_unique<Texture2D>(getGraphicsDeviceProperty(), width, height, false, SurfaceFormat::Color);
}

// The logical view in output pixels: letterboxed (the SDL3 host's SDL_LOGICAL_PRESENTATION_LETTERBOX)
// or by whole factors only ("Whole pixels", SDL_LOGICAL_PRESENTATION_INTEGER_SCALE).
Rect PortGame::LogicalRect(int outW, int outH) const
{
    Rect r;
    if (outW <= 0 || outH <= 0 || viewWidth_ <= 0 || viewHeight_ <= 0) return r;
    double scale = std::min((double)outW / viewWidth_, (double)outH / viewHeight_);
    if (integerScale_ && scale >= 1.0) scale = std::floor(scale);
    r.w = (int)std::lround(viewWidth_ * scale);
    r.h = (int)std::lround(viewHeight_ * scale);
    r.x = (outW - r.w) / 2;
    r.y = (outH - r.h) / 2;
    return r;
}

Rect PortGame::FrameRect() const { return LogicalRect(outputWidth_, outputHeight_); }

float PortGame::PixelsPerPoint() const
{
    CNA::Platform::IPlatformWindow* window = PlatformWindow();
    if (window == nullptr) return 1.0f;
    const CNA::Platform::WindowBounds bounds = window->GetClientBounds();
    const CNA::Platform::WindowSize pixels = window->GetPixelSize();
    if (bounds.width <= 0 || pixels.width <= 0) return 1.0f;
    return (float)pixels.width / (float)bounds.width;
}

void PortGame::WindowToLogical(float wx, float wy, float& lx, float& ly) const
{
    const float ppp = PixelsPerPoint();
    const int outW = outputWidth_ > 0 ? outputWidth_ : graphics_.getPreferredBackBufferWidthProperty();
    const int outH = outputHeight_ > 0 ? outputHeight_ : graphics_.getPreferredBackBufferHeightProperty();
    const Rect r = LogicalRect(outW, outH);
    if (r.w <= 0 || r.h <= 0)
    {
        lx = wx;
        ly = wy;
        return;
    }
    lx = (wx * ppp - (float)r.x) * (float)viewWidth_ / (float)r.w;
    ly = (wy * ppp - (float)r.y) * (float)viewHeight_ / (float)r.h;
}

void PortGame::LogicalToWindow(float lx, float ly, float& wx, float& wy) const
{
    const float ppp = PixelsPerPoint();
    const int outW = outputWidth_ > 0 ? outputWidth_ : graphics_.getPreferredBackBufferWidthProperty();
    const int outH = outputHeight_ > 0 ? outputHeight_ : graphics_.getPreferredBackBufferHeightProperty();
    const Rect r = LogicalRect(outW, outH);
    wx = ((float)r.x + lx * (float)r.w / (float)viewWidth_) / ppp;
    wy = ((float)r.y + ly * (float)r.h / (float)viewHeight_) / ppp;
}

void PortGame::SetFullscreen(bool on)
{
    if (config_.touchScreen) return;   // touch screens: always full screen
    fullscreen_ = on;
    if (CNA::Platform::IPlatformWindow* window = PlatformWindow())
        window->SetFullscreenMode(on ? CNA::Platform::WindowFullscreenMode::BorderlessFullscreen
                                     : CNA::Platform::WindowFullscreenMode::Windowed);
}

bool PortGame::VSync() const
{
#ifdef __EMSCRIPTEN__
    return true;   // the browser's animation frames pace the presents (host_cna.cpp)
#else
    const CNA::GraphicsRendererType type = CNA::GraphicsRendererSelection::GetActive();
    if (type == CNA::GraphicsRendererType::Software) return cpuPresenter_ != nullptr && cpuVSync_;
    return graphics_.getSynchronizeWithVerticalRetraceProperty() && HasPixels(type) && PlatformWindow() != nullptr;
#endif
}

void PortGame::Draw(const GameTime& gameTime)
{
    GraphicsDevice& device = getGraphicsDeviceProperty();
    const PresentationParameters& pp = device.getPresentationParametersProperty();
    outputWidth_ = pp.getBackBufferWidthProperty();
    outputHeight_ = pp.getBackBufferHeightProperty();

    // A new back buffer size (the window resized, full screen) may come with a reset device: the frame
    // kept since the last upload (SetFrame) is uploaded again rather than trusted to have survived.
    if (haveFrame_ && (outputWidth_ != uploadedForWidth_ || outputHeight_ != uploadedForHeight_)) frameDirty_ = true;
    if (haveFrame_ && frameDirty_)
    {
        EnsureTexture(frame_, frameW_, frameH_);
        // A texture SpriteBatch drew stays bound to slot 0, and CNA refuses SetData on a bound texture.
        device.getTexturesProperty()(0, nullptr);
        frame_->SetData(frameRgba_.data(), (int)frameRgba_.size());
        frameDirty_ = false;
        framesUploaded_++;
        uploadedForWidth_ = outputWidth_;
        uploadedForHeight_ = outputHeight_;
    }
    if (overlayDirty_ && overlayW_ > 0)
    {
        EnsureTexture(overlay_, overlayW_, overlayH_);
        device.getTexturesProperty()(0, nullptr);
        overlay_->SetData(overlayRgba_.data(), (int)overlayRgba_.size());
        overlayDirty_ = false;
    }

    const Rect dest = LogicalRect(outputWidth_, outputHeight_);
    const Rectangle destination(dest.x, dest.y, dest.w, dest.h);

    // A frame enlarged by a factor that is not whole: first by the next whole factor with nearest
    // sampling (every pixel the same size), then reduced to the window with linear filtering -- the SDL3
    // host's sharp_frame(). Done before the back buffer is drawn: switching render targets may discard it.
    bool sharp = false;
    if (haveFrame_ && frame_ && !integerScale_ && frameH_ > 0)
    {
        const double scale = (double)dest.h / (double)frameH_;
        if (scale > 1.0 && std::fabs(scale - std::round(scale)) >= 0.01)
        {
            const int factor = (int)std::ceil(scale);
            const int w = frameW_ * factor, h = frameH_ * factor;
            if (w <= 8192 && h <= 8192)
            {
                if (!sharp_ || sharp_->getWidthProperty() != w || sharp_->getHeightProperty() != h)
                {
                    device.getTexturesProperty()(0, nullptr);
                    sharp_.reset();
                    sharp_ = std::make_unique<RenderTarget2D>(device, w, h);
                }
                device.SetRenderTarget(sharp_.get());
                device.Clear(Color::Black);
                batch_->Begin(SpriteSortMode::Deferred, &BlendState::Opaque, &SamplerState::PointClamp, nullptr,
                              nullptr);
                batch_->Draw(*frame_, Rectangle(0, 0, w, h), Color::White);
                batch_->End();
                device.SetRenderTarget(nullptr);
                sharp = true;
            }
        }
    }

    device.Clear(Color::Black);
    if (haveFrame_ && frame_)
    {
        batch_->Begin(SpriteSortMode::Deferred, &BlendState::Opaque,
                      sharp ? &SamplerState::LinearClamp : &SamplerState::PointClamp, nullptr, nullptr);
        if (sharp) batch_->Draw(*sharp_, destination, Color::White);
        else batch_->Draw(*frame_, destination, Color::White);
        batch_->End();
    }
    if (overlayW_ > 0 && overlay_)
    {
        batch_->Begin(SpriteSortMode::Deferred, &BlendState::NonPremultiplied, &SamplerState::PointClamp, nullptr,
                      nullptr);
        batch_->Draw(*overlay_, Rectangle(0, 0, overlayW_, overlayH_), Color::White);
        batch_->End();
    }
    if (config_.presentCheck && haveFrame_) CheckPresented(dest);
    PresentCpu();
    Game::Draw(gameTime);
}

// Tests: the presented back buffer must hold the uploaded frame exactly where it is shown 1:1 (a
// 640x480 window at --scale 1). Other sizes are not compared (sampling at fractional scales may
// legitimately differ by renderer); readback-less renderers (HEADLESS, STUB) are not compared.
void PortGame::CheckPresented(const Rect& dest)
{
    if (!HasPixels(CNA::GraphicsRendererSelection::GetActive())) return;
    if (dest.w != frameW_ || dest.h != frameH_ || dest.x < 0 || dest.y < 0) return;
    std::vector<Color> pixels((size_t)outputWidth_ * (size_t)outputHeight_);
    try
    {
        getGraphicsDeviceProperty().GetBackBufferData(pixels.data(), (int)pixels.size());
    }
    catch (const std::exception& e)
    {
        presentFailure_ = std::string("back-buffer readback failed: ") + e.what();
        presentMismatches_++;
        return;
    }
    presentChecks_++;
    long bad = 0;
    for (int y = 0; y < frameH_; y++)
    {
        const uint8_t* expected = frameRgba_.data() + (size_t)y * frameW_ * 4;
        for (int x = 0; x < frameW_; x++)
        {
            const Color& c = pixels[(size_t)(dest.y + y) * outputWidth_ + dest.x + x];
            if (c.getRProperty() != expected[x * 4] || c.getGProperty() != expected[x * 4 + 1] ||
                c.getBProperty() != expected[x * 4 + 2])
                bad++;
        }
    }
    if (bad != 0)
    {
        presentMismatches_++;
        if (presentFailure_.empty())
            presentFailure_ = "present " + std::to_string(presentChecks_) + ": " + std::to_string(bad) + " pixels differ";
    }
}
}  // namespace blupi::cna
