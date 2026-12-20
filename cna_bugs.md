# CNA defects found by the CNA port

Confirmed defects of CNA (`../../libcna/cna`, read-only for this repository) that the CNA port
(`cna_port/`) ran into. Only CNA behaviour that contradicts CNA's own documented contract is listed;
unsupported features and mistakes of the port are not. CNA is not changed from here (its `AGENTS.md`
forbids AI-made changes); each entry says how the port works around it.

## CNA-1: SOFTWARE never puts pixels into a caller-supplied window (`DeviceWindowHandle`)

- **CNA commit:** `ef352b6a03f8b403d9f73d28420b74192d29681f` (CNA 0.3.0-6), sharp-runtime `6f59d393`,
  easy-gl `6fde799a`, meta-gl `90273513`.
- **API / module:** `Microsoft::Xna::Framework::Graphics::PresentationParameters::setDeviceWindowHandleProperty`
  with the SOFTWARE renderer (`modules/graphics`, `modules/renderers/software`), on the SDL3 platform
  (`CNA_PLATFORM=SDL3`); the window made by `CNA::Platform::IPlatform::CreateWindow`.
- **Platform and renderer:** Linux x86_64 (Debian 13, GCC 14.2, Mesa 25.0.7), multi-renderer build
  (`OPENGLES3;OPENGL33;SDLGPU;WEBGPU;FNA3D;SOFTWARE;HEADLESS;STUB`), renderer SOFTWARE. Reproduced on a
  private Weston + Xwayland display (`tools/platform/run_gpu_tests_private.sh`) and on a plain Xvfb X11
  display (`SDL_VIDEO_DRIVER=x11`).
- **Documented contract:** `docs/graphics-renderer-feature-matrix.md`: "SOFTWARE remains windowless by
  default; nonzero `PresentationParameters.DeviceWindowHandle` explicitly attaches its own platform
  window/presenter." `docs/software-renderer.md`: where the platform supplies an
  `IPlatformSurfacePresenter`, `Present()` "passes a tightly packed, top-down RGBA8 frame to that
  presenter". The SDL3 platform advertises `PlatformCapability::SurfacePresentation`.
- **Minimal reproduction:** `cna_port/tests/repro_software_window.cpp` (CNA's public API only, no game code):
  the platform from `CNA::Platform::PlatformFactory::Create()` is given to a `Game` (its CNAEXT constructor);
  the `GraphicsDeviceManager` subclass overrides `OnPreparingDeviceSettings` and sets
  `PresentationParameters::setDeviceWindowHandleProperty` to `GetWindowHandle()` of a 320x240 window made by
  that platform's `IPlatform::CreateWindow`; `Draw` clears to `Color::Red`; after 1.5 s the window is
  captured from the X server (`cna_port/tests/repro_software_window.sh`, `xwd`). CTest:
  `ctest -L cna_repro` in `build/cna-linux`, on a private display
  (`tools/platform/run_gpu_tests_private.sh build/cna-linux -L cna_repro`).
- **Expected:** the window shows red (as it does with the same program and `OPENGLES3`).
- **Actual:** the window is created and mapped (320x240), and stays black: mean colour `0 0 0` with
  SOFTWARE, `1 0 0` with OPENGLES3. The device does receive the handle (logged from the hook) and the
  game runs; nothing reaches the window. With the full port the 640x480 window was black likewise,
  while `GraphicsDevice::GetBackBufferData` returned the correct frame (the port's present check).
- **Evidence:** `build/cna-linux/tests/repro_SOFTWARE/` and `repro_OPENGLES3/` (output and captures),
  2026-12-20; the feature matrix itself notes that "real native-client captures are built and await
  private owner execution".
- **Port-side workaround:** for SOFTWARE the port keeps the device off-screen (no `DeviceWindowHandle`),
  makes the window itself (`IPlatform::CreateWindow`), reads the finished back buffer
  (`GetBackBufferData`, HiDef profile) and presents it through the platform's public surface presenter
  (`IPlatform::CreateSurfacePresenter`, `IPlatformSurfacePresenter::Present`) —
  `cna_port/platform/cna_game.cpp` (`PortGame::PrepareDevice`, `PortGame::PresentCpu`). With it the
  window shows the game's frame exactly (`cna_window_visible_SOFTWARE`: 0 of 307,200 pixels differ).
