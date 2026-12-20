# CNA port on macOS and iOS

Prepared, not yet built: CNA's Apple builds need a Mac with Xcode (CNA `docs/apple-platforms.md`). The CMake
project needs no change for them; this folder holds the iOS `Info.plist` template.

## macOS

```bash
export CCACHE_DIR=... CCACHE_BASEDIR=...           # optional
cmake -S cna_port -B build/cna-macos -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo
cmake --build build/cna-macos --parallel 4
open build/cna-macos/blupi-cna.app --args --data "/path/to/Speedy Blupi"
```

- Renderers: SDLGPU (Metal; CNA's default on macOS, not re-qualified by CNA), OPENGL33, WEBGPU (needs a
  wgpu-native release: `-DCNA_WEBGPU_ROOT=...`), FNA3D, SOFTWARE, HEADLESS, STUB. Drop any that does not
  build with `-DCNA_GRAPHICS_RENDERERS="SDLGPU;OPENGL33;SOFTWARE;HEADLESS;STUB"`.
- The programs are application bundles (`CNA_APPLE_BUNDLE_MACOS_EXECUTABLES`, CNA's
  `cna_apple_configure_bundle`); the SoundFont is in `Contents/Resources`. macOS 13.3 or later.
- Saves: `~/Library/Application Support/Epsitec/Speedy Blupi CNA/`.

## iOS and iPadOS (iPhone 13: arm64, iOS 16.3 or later)

```bash
cmake -S cna_port -B build/cna-ios -G Xcode \
      -DCMAKE_TOOLCHAIN_FILE=../../libcna/cna/cmake/toolchains/ios.cmake \
      -DCNA_APPLE_DEVELOPMENT_TEAM=<your team id>
cmake --build build/cna-ios --config RelWithDebInfo --target blupi-cna
# or open build/cna-ios/blupi_cna_port.xcodeproj in Xcode, choose the device and run
```

- The simulator: add `-DCNA_IOS_SIMULATOR=ON`.
- Renderers: SDLGPU and SOFTWARE, the two CNA allows on iOS (`cmake/ApplePlatform.cmake`); CNA has only run
  SOFTWARE in the simulator and has never built SDLGPU for iOS, so start with `--renderer SOFTWARE` if
  SDLGPU fails (Xcode: Edit Scheme, Arguments). Networking (CNA's) is off on iOS; the game's own
  multiplayer code is compiled in but untested there.
- Game data: the app's Documents folder is shared (`Info.iOS.plist.in`: `UIFileSharingEnabled`,
  `LSSupportsOpeningDocumentsInPlace`). Copy the game's folder into "Speedy Blupi (blupi-cna)" with the
  Files app or the Finder; the program finds it in Documents or one folder below. Saves go to the app's
  Library folder.
- Controls: the touch layout of the Android version (joystick, jump, fire, pause; the editor's pad), any
  other finger as the mouse.
- Without a team id the bundle is built unsigned (simulator only); a device needs a signing team.

## Status

Not built or run here (no Mac in this environment). Expected open points, to check on the Mac: whether CNA's
SDLGPU builds for iOS at all, SOFTWARE's window on iOS (on Linux the port presents SOFTWARE's frame itself,
`cna_bugs.md` CNA-1; that path uses CNA's platform surface presenter, which exists on iOS), and the touch
controls' size on a phone.
