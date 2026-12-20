// Minimal reproduction for cna_bugs.md (SOFTWARE presentation into a caller window): CNA's public API
// only, no game code. A Game whose GraphicsDeviceManager, in its PreparingDeviceSettings hook, gives
// the device a window made through the Game's platform (IPlatform::CreateWindow) as
// PresentationParameters.DeviceWindowHandle -- the documented way to attach SOFTWARE to a window --
// clears the back buffer to red and presents for 3 seconds, then exits. The window's pixels are
// captured from the X server by tests/repro_software_window.sh while it runs.
// Usage: cna_repro_software_window RENDERER
#include "CNA/GraphicsRendererSelection.hpp"
#include "CNA/GraphicsRendererType.hpp"
#include "CNA/Platform/IPlatform.hpp"
#include "CNA/Platform/PlatformFactory.hpp"
#include "Microsoft/Xna/Framework/Color.hpp"
#include "Microsoft/Xna/Framework/Game.hpp"
#include "Microsoft/Xna/Framework/GameTime.hpp"
#include "Microsoft/Xna/Framework/GraphicsDeviceInformation.hpp"
#include "Microsoft/Xna/Framework/GraphicsDeviceManager.hpp"
#include "Microsoft/Xna/Framework/PreparingDeviceSettingsEventArgs.hpp"
#include "Microsoft/Xna/Framework/Graphics/GraphicsDevice.hpp"
#include "Microsoft/Xna/Framework/Graphics/PresentationParameters.hpp"

#include <chrono>
#include <cstdio>
#include <memory>
#include <string>

using namespace Microsoft::Xna::Framework;

class ReproGame;

class ReproGraphics final : public GraphicsDeviceManager
{
public:
    ReproGraphics(Game* game, CNA::Platform::IPlatform& platform) : GraphicsDeviceManager(game), platform_(platform) {}
    std::unique_ptr<CNA::Platform::IPlatformWindow> window;

protected:
    void OnPreparingDeviceSettings(System::Object* sender, PreparingDeviceSettingsEventArgs& args) override
    {
        if (CNA::GraphicsRendererSelection::GetSelected() == CNA::GraphicsRendererType::Software)
        {
            if (!window)
            {
                CNA::Platform::WindowDescription d;
                d.title = "cna repro";
                d.width = 320;
                d.height = 240;
                window = platform_.CreateWindow(d);
            }
            args.getGraphicsDeviceInformationProperty().getPresentationParametersProperty().setDeviceWindowHandleProperty(
                window->GetWindowHandle());
            std::fprintf(stderr, "repro: SOFTWARE window handle %zx\n", (size_t)window->GetWindowHandle());
        }
        GraphicsDeviceManager::OnPreparingDeviceSettings(sender, args);
    }

private:
    CNA::Platform::IPlatform& platform_;
};

class ReproGame final : public Game
{
public:
    explicit ReproGame(std::unique_ptr<CNA::Platform::IPlatform> platform, CNA::Platform::IPlatform& raw)
        : Game(std::move(platform)), graphics_(this, raw)
    {
        graphics_.setPreferredBackBufferWidthProperty(320);
        graphics_.setPreferredBackBufferHeightProperty(240);
        start_ = std::chrono::steady_clock::now();
    }
    ~ReproGame() override { (void)graphics_.window.release(); }

protected:
    void Update(GameTime& t) override
    {
        Game::Update(t);
        if (std::chrono::steady_clock::now() - start_ > std::chrono::seconds(3)) Exit();
    }
    void Draw(const GameTime& t) override
    {
        getGraphicsDeviceProperty().Clear(Color::Red);
        Game::Draw(t);
    }

private:
    ReproGraphics graphics_;
    std::chrono::steady_clock::time_point start_;
};

int main(int argc, char** argv)
{
    if (argc < 2) return 2;
    CNA::GraphicsRendererSelection::SetPreferred(std::string(argv[1]));
    auto platform = CNA::Platform::PlatformFactory::Create();
    CNA::Platform::IPlatform& raw = *platform;
    ReproGame game(std::move(platform), raw);
    game.Run();
    std::fprintf(stderr, "repro: %s ran\n", argv[1]);
    return 0;
}
