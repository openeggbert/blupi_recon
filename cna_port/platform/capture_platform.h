// The CNA platform the port's Game runs on, unchanged, with one addition: every event it delivers to
// CNA is also kept for the port (cna_port/README.md, "Input").
//
// The historical game is driven by Win32 messages: WM_KEYDOWN with the auto-repeat flag, button down
// and up, WM_CHAR, activation. XNA's polling API (Keyboard/Mouse state) has no auto-repeat and no
// button-up events, so the CNA host reads CNA's own platform events (CNA/Platform/PlatformEvent.hpp,
// public, not CNA/Internal) as CNA receives them, in their order, and turns them into the host events
// of port/common/platform/host.h exactly as the SDL3 host turns SDL's events into them.
//
// Every call is forwarded to the platform CNA would have created itself (PlatformFactory); the Game
// is given this object through its CNAEXT constructor Game(std::unique_ptr<IPlatform>).
#ifndef BLUPI_CNA_CAPTURE_PLATFORM_H
#define BLUPI_CNA_CAPTURE_PLATFORM_H

#include "CNA/Platform/IPlatform.hpp"

#include <memory>
#include <string>
#include <vector>

namespace blupi::cna
{
class CapturePlatform final : public CNA::Platform::IPlatform
{
public:
    explicit CapturePlatform(std::unique_ptr<CNA::Platform::IPlatform> inner);

    // The events of the polls since the last call, oldest first.
    void TakeEvents(std::vector<CNA::Platform::PlatformEvent>& destination);
    CNA::Platform::IPlatform& Inner() { return *inner_; }
    // The window CNA created last through this platform (owned by CNA), or nullptr.
    CNA::Platform::IPlatformWindow* Window() const { return window_; }

    const std::string& GetName() const override;
    CNA::Platform::PlatformCapabilities GetCapabilities() const override;
    bool Supports(CNA::Platform::PlatformCapability capability) const override;
    void AcquireSubsystem(CNA::Platform::PlatformSubsystem subsystem) override;
    void ReleaseSubsystem(CNA::Platform::PlatformSubsystem subsystem) override;
    bool IsSubsystemInitialized(CNA::Platform::PlatformSubsystem subsystem) const override;
    std::unique_ptr<CNA::Platform::IPlatformWindow> CreateWindow(
        const CNA::Platform::WindowDescription& description) override;
    std::unique_ptr<CNA::Platform::IPlatformWindow> AdoptWindow(CNA::Platform::WindowId windowId) override;
    std::unique_ptr<CNA::Platform::IPlatformWindow> AdoptWindowHandle(std::uintptr_t handle) override;
    std::unique_ptr<CNA::Platform::IPlatformWindow> AdoptNativeWindowHandle(std::uintptr_t handle) override;
    void PollEvents(std::vector<CNA::Platform::PlatformEvent>& destination) override;
    std::uint64_t GetPerformanceCounter() const override;
    std::uint64_t GetPerformanceFrequency() const override;
    std::uint64_t GetTicksMilliseconds() const override;
    void Delay(std::uint32_t milliseconds) override;
    CNA::Platform::IPlatformKeyboard* GetKeyboard() override;
    CNA::Platform::IPlatformMouse* GetMouse() override;
    CNA::Platform::IPlatformGamepad* GetGamepad() override;
    CNA::Platform::IPlatformJoystick* GetJoystick() override;
    CNA::Platform::IPlatformTextInput* GetTextInput() override;
    CNA::Platform::IPlatformSensors* GetSensors() override;
    CNA::Platform::IPlatformHaptics* GetHaptics() override;
    CNA::Platform::IPlatformInputDevices* GetInputDevices() override;
    CNA::Platform::IPlatformClipboard* GetClipboard() override;
    CNA::Platform::IPlatformClipboard* GetPrimarySelection() override;
    CNA::Platform::IPlatformDisplays* GetDisplays() override;
    CNA::Platform::IPlatformDialogs* GetDialogs() override;
    CNA::Platform::IPlatformFileSystem* GetFileSystem() override;
    CNA::Platform::IPlatformSystemInfo* GetSystemInfo() override;
    CNA::Platform::IPlatformGlContext* GetGlContext() override;
    std::unique_ptr<CNA::Platform::IPlatformSurfacePresenter> CreateSurfacePresenter(
        CNA::Platform::IPlatformWindow& window) override;

protected:
    CNA::Platform::IPlatformTray* GetTrayService() override;
    CNA::Platform::IPlatformCameraProvider* GetCameraService() override;

private:
    std::unique_ptr<CNA::Platform::IPlatform> inner_;
    std::vector<CNA::Platform::PlatformEvent> captured_;
    CNA::Platform::IPlatformWindow* window_ = nullptr;
};
}  // namespace blupi::cna

#endif
