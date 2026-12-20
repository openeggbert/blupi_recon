// See capture_platform.h.
#include "capture_platform.h"

#include <utility>

namespace blupi::cna
{
using namespace CNA::Platform;

CapturePlatform::CapturePlatform(std::unique_ptr<IPlatform> inner) : inner_(std::move(inner)) {}

void CapturePlatform::TakeEvents(std::vector<PlatformEvent>& destination)
{
    destination.insert(destination.end(), std::make_move_iterator(captured_.begin()),
                       std::make_move_iterator(captured_.end()));
    captured_.clear();
}

void CapturePlatform::PollEvents(std::vector<PlatformEvent>& destination)
{
    // The platform may append to the caller's vector or refill it: keep what this poll added.
    size_t before = destination.size();
    inner_->PollEvents(destination);
    if (destination.size() < before) before = 0;
    captured_.insert(captured_.end(), destination.begin() + (std::ptrdiff_t)before, destination.end());
}

const std::string& CapturePlatform::GetName() const { return inner_->GetName(); }
PlatformCapabilities CapturePlatform::GetCapabilities() const { return inner_->GetCapabilities(); }
bool CapturePlatform::Supports(PlatformCapability capability) const { return inner_->Supports(capability); }
void CapturePlatform::AcquireSubsystem(PlatformSubsystem subsystem) { inner_->AcquireSubsystem(subsystem); }
void CapturePlatform::ReleaseSubsystem(PlatformSubsystem subsystem) { inner_->ReleaseSubsystem(subsystem); }
bool CapturePlatform::IsSubsystemInitialized(PlatformSubsystem subsystem) const
{
    return inner_->IsSubsystemInitialized(subsystem);
}
std::unique_ptr<IPlatformWindow> CapturePlatform::CreateWindow(const WindowDescription& description)
{
    std::unique_ptr<IPlatformWindow> window = inner_->CreateWindow(description);
    if (window) window_ = window.get();
    return window;
}
std::unique_ptr<IPlatformWindow> CapturePlatform::AdoptWindow(WindowId windowId) { return inner_->AdoptWindow(windowId); }
std::unique_ptr<IPlatformWindow> CapturePlatform::AdoptWindowHandle(std::uintptr_t handle)
{
    return inner_->AdoptWindowHandle(handle);
}
std::unique_ptr<IPlatformWindow> CapturePlatform::AdoptNativeWindowHandle(std::uintptr_t handle)
{
    return inner_->AdoptNativeWindowHandle(handle);
}
std::uint64_t CapturePlatform::GetPerformanceCounter() const { return inner_->GetPerformanceCounter(); }
std::uint64_t CapturePlatform::GetPerformanceFrequency() const { return inner_->GetPerformanceFrequency(); }
std::uint64_t CapturePlatform::GetTicksMilliseconds() const { return inner_->GetTicksMilliseconds(); }
void CapturePlatform::Delay(std::uint32_t milliseconds) { inner_->Delay(milliseconds); }
IPlatformKeyboard* CapturePlatform::GetKeyboard() { return inner_->GetKeyboard(); }
IPlatformMouse* CapturePlatform::GetMouse() { return inner_->GetMouse(); }
IPlatformGamepad* CapturePlatform::GetGamepad() { return inner_->GetGamepad(); }
IPlatformJoystick* CapturePlatform::GetJoystick() { return inner_->GetJoystick(); }
IPlatformTextInput* CapturePlatform::GetTextInput() { return inner_->GetTextInput(); }
IPlatformSensors* CapturePlatform::GetSensors() { return inner_->GetSensors(); }
IPlatformHaptics* CapturePlatform::GetHaptics() { return inner_->GetHaptics(); }
IPlatformInputDevices* CapturePlatform::GetInputDevices() { return inner_->GetInputDevices(); }
IPlatformClipboard* CapturePlatform::GetClipboard() { return inner_->GetClipboard(); }
IPlatformClipboard* CapturePlatform::GetPrimarySelection() { return inner_->GetPrimarySelection(); }
IPlatformDisplays* CapturePlatform::GetDisplays() { return inner_->GetDisplays(); }
IPlatformDialogs* CapturePlatform::GetDialogs() { return inner_->GetDialogs(); }
IPlatformFileSystem* CapturePlatform::GetFileSystem() { return inner_->GetFileSystem(); }
IPlatformSystemInfo* CapturePlatform::GetSystemInfo() { return inner_->GetSystemInfo(); }
IPlatformGlContext* CapturePlatform::GetGlContext() { return inner_->GetGlContext(); }
std::unique_ptr<IPlatformSurfacePresenter> CapturePlatform::CreateSurfacePresenter(IPlatformWindow& window)
{
    return inner_->CreateSurfacePresenter(window);
}
// The two services the interface reaches through its public, non-virtual GetTray()/GetCamera().
IPlatformTray* CapturePlatform::GetTrayService() { return inner_->GetTray(); }
IPlatformCameraProvider* CapturePlatform::GetCameraService() { return inner_->GetCamera(); }
}  // namespace blupi::cna
