# Speedy Blupi and Speedy Eggbert — CNA port

The reconstructed games on [CNA](https://github.com/libcna/cna), the C++ reimplementation of the XNA 4.0
programming model: Speedy Blupi 1 and Speedy Eggbert 1 (with the June 1998 Blupi demo, the Eggbert demo and
Speedy Eggbert SE Valueware) and Speedy Blupi 2 and Speedy Eggbert 2, on Linux, Windows, Android, the web,
macOS and iOS, with every renderer CNA offers on each.

It is **additive**: everything lives in `cna_port/` (plus the repository root's `cna_bugs.md`). The
historical source (`src/`, `games/`), the SDL3 port (`port/`), the Free API / FreeDirect build (`freeapi/`)
and the matching tools are not changed and do not depend on it. The CNA checkout is used read-only.

- CNA: `../../libcna/cna` at **`ef352b6a03f8b403d9f73d28420b74192d29681f`** (0.3.0-6), with sharp-runtime
  `6f59d393` (0.3.0), easy-gl `6fde799a` (0.1.2), meta-gl `90273513` (0.4.2). CMake prints the commit it
  configures with.
- Version of the CNA port: `VERSION.txt` (0.1.0).
- Status and results: [docs/STATUS.md](docs/STATUS.md). CNA defects: [../cna_bugs.md](../cna_bugs.md).

## Architecture

The SDL3 port already separates the game from the machine: its game adapters (`port/games/*/game`), launcher
(`port/common/app`), software renderer (`port/common/render`), compatibility layer (`port/common/compat`),
UI and multiplayer code contain no SDL; SDL is confined to `port/common/platform/` behind plain C++ headers
(`host.h`, `audio.h`, `music.h`, `track.h`, `vfs.h`, `cursor.h`, `language.h`). The CNA port compiles all
of that **unchanged, from where it is**, and implements those headers on CNA:

| Part | Files | Origin |
|---|---|---|
| Historical code | `src/`, `games/sb1-eggbert-demo`, `games/sb1-eggbert-value`, `games/sb1-blupi-demo/src`, `games/sb2/src` | unchanged, in the SDL3 port's compile contexts (forced includes, `-fsigned-char`, CP1252) |
| Game adapters, launcher, render, scene, UI, net | `port/common/{app,compat,render,scene,ui,net,pixmap,sound,presentation}`, `port/games/*/game` | unchanged |
| SDL-free platform files | `port/common/platform/{vfs,cursor,language}.cpp` | unchanged |
| **CNA host** | `platform/host_cna.cpp` (`host.h`), `cna_game.*` (the CNA `Game`), `capture_platform.*`, `audio_cna.cpp`, `renderer_choice.*`, `entry_cna.cpp`, `frame_convert.h`, `wav_pcm.*` | new |
| Derived files | `platform/music_cna.cpp` (←`music.cpp`), `track_cna.cpp` (←`track.cpp`), `touch_cna.*` (←`touch.*`), `ui/options_screen.cpp` (←`options_screen.cpp`), `web/*` (←`port/web`), `android/` (←`port/android`) | each names its origin and its changes in its header |
| Program identity | `app/identity.cpp` | new (see below) |

**Game loop.** The SDL3 port's launcher keeps owning the loop: the 50 ms tick (one `TimerStep`, one
`Build`), posted messages, the order of window messages, display-rate presentation and interpolation are
exactly the SDL3 port's. CNA is driven one frame at a time with `Game::RunFrameEXT()` (CNAEXT) from the host
calls: an event poll pumps a CNA frame that does not draw (`BeginDraw` returns false), a present pumps one
that uploads the composed frame and draws it. CNA's `Update` clock therefore never drives the game; the
CNA `Game` runs with `IsFixedTimeStep = false` and only carries events, audio and presents. CNA has no
blocking wait for events (`IPlatform::PollEvents` only), so while the launcher waits for the next tick the
host sleeps in slices of at most 10 ms and pumps a CNA frame after each; the last runs at the deadline, so
every event before a tick still reaches the game before that tick, and the audio queue (70 ms) stays fed. In the
browser the host yields to the page with Asyncify (`emscripten_sleep`, one animation frame per present),
as CNA's own Emscripten loop requires.

**Input.** XNA's polling API has no key auto-repeat, no button-up events and no text order, which the
historical game needs (WM_KEYDOWN with the repeat bit, WM_CHAR, button messages). The CNA `Game` is given a
platform (`CapturePlatform`) that forwards every call to the platform CNA would have created itself
(`PlatformFactory::Create()`), and also keeps the events CNA receives (`CNA/Platform/PlatformEvent.hpp`, a
public header). `host_cna.cpp` turns them into host events exactly as the SDL3 host turns SDL's: the same
virtual keys, auto-repeat flag, cp1252 text, frame-relative mouse, gamepad-as-keyboard mapping, Start as
Escape, Alt+Enter, focus and quit. Gamepad state for the game's joystick comes from XNA's `GamePad`
(no dead zone), names from CNA's platform gamepad service.

**Presentation.** The frame is the SDL3 port's own composition (the game's 8-bit or RGB565 screen through
its reference renderer, cursor, overlays, widescreen view, higher-resolution images), 0xAARRGGBB. The host
reorders it to RGBA once (`frame_convert.h`) and uploads it into a `SurfaceFormat::Color` texture, the one
format every CNA renderer accepts, then draws it with `SpriteBatch` into a back buffer of the window's pixel
size (`PresentationMode::NativeBackBuffer`): letterboxed or by whole factors, nearest sampling, and for a
non-whole enlargement first enlarged by the next whole factor into a render target and then reduced with
linear filtering — the SDL3 host's "sharp" scaling. A texture is unbound from slot 0 before each upload
(CNA refuses `SetData` on a bound texture). The launcher presents at the display rate, but the game changes
its frame at most 20 times a second unless smooth motion is on or the cursor moves: a frame equal to the
last one (compared with `memcmp`) is neither reordered nor uploaded again, only drawn from the texture
already there, which is uploaded again after a change of the back buffer's size.

**Presentation cost** (`build/cna-linux/tests/cna_bench_present`, Ryzen 7 PRO 7840U, one core): reordering
the frame costs 0.10 ms at 640×480, 0.21 ms for a 21:9 view, 0.41 ms with 2× images, 1.7 ms with 4× images
and 3.4 ms for a 21:9 view with 4× images (about 10–12 GB/s). Only the last is significant at 144 Hz
(half a frame of one core); there the composition of the frame itself and its upload (34 MB per present)
cost more than the reordering. `SurfaceFormat::Bgr565` (XNA's 16-bit format, the same bit layout as the
game's RGB565) would not help: the host receives a 32-bit composed frame, and WEBGPU, FNA3D, HEADLESS and
STUB refuse `Bgr565` textures; `ColorBgraEXT` exists only on DIRECTX9. Processor time of whole runs, before
and after the host skipped unchanged frames and waited in longer slices: `docs/STATUS.md`, "Processor time".

**Audio.** The SDL3 port's mixer (DirectSound semantics: position kept on Stop, a finished buffer replays,
volume and pan in hundredths of a decibel) and its TinySoundFont MIDI synthesizer, mixed at 44.1 kHz and
streamed into one XNA `DynamicSoundEffectInstance` (float buffers through the CNAEXT
`SubmitFloatBufferEXT`), three 23 ms buffers ahead. The game's 8/16-bit sound buffers are converted with a
linear resampler (`wav_pcm.h`; SDL3's resampler is band-limited, so samples are not bit-identical to the
SDL3 port's). CNA has no MIDI support of its own (its `Song` plays sampled formats only), hence the port's
synthesizer. Song end notifications (`MM_MCINOTIFY`), volume mapping and suspend/restart are the SDL3
port's code.

**Program identity.** The SDL3 port's game adapters name their program, settings file and user folder after
SDL3 and call `blupi::app::Run`. In the CNA programs `main.cpp` is compiled with `-DRun=CnaRun` (no source
change); `app/identity.cpp`'s `CnaRun` renames them (`blupi-cna`, `blupi-cna.json`, "Speedy Blupi CNA") and
calls the unchanged launcher. Settings and saves of the two ports never mix. The multiplayer protocol keeps
the SDL3 port's identity, so CNA and SDL3 players can play together.

**Public API only.** The port uses `Microsoft::Xna::Framework::*`, CNAEXT members (`RunFrameEXT`,
`TextInputEXT`, `SubmitFloatBufferEXT`, `MouseCursor::FromTexture2D`, `PresentationMode`, `GetPlatformEXT`,
renderer selection) and the public `CNA/Platform/*` headers; never `CNA/Internal/*`, and no SDL call. The
Android app's Java side extends SDL's `SDLActivity` from CNA's vendored SDL, as every CNA Android app does.

## Programs

| Program (desktop) | Android library | Targets (`targets.json`) | Historical source |
|---|---|---|---|
| `blupi-cna` | `libmain.so` | `sb1/blupi/us`, `de`, `fr`; `sb1/eggbert/en`, `de`, `es`, `fr`, `it`, `pt` | `src/` |
| `blupi-demo-cna` | `libblupi_demo.so` | `sb1/blupi/demo` | `games/sb1-blupi-demo/src` |
| `eggbert-demo-cna` | `libeggbert_demo.so` | `sb1/eggbert/demo` | `src/` + overlay `games/sb1-eggbert-demo` |
| `eggbert-value-cna` | `libeggbert_value.so` | `sb1/eggbert/value` | `src/` + overlay `games/sb1-eggbert-value` |
| `blupi2-cna` | `libblupi2.so` | `sb2/blupi/en`, `de`, `fr`; `sb2/eggbert/en` | `games/sb2/src` |

As in the SDL3 port, the edition is recognised from the data (the title image), the installed language from
the installed executable's size and hash (read, never run); the language packs are built in and can be
switched (`--language`, Display options). The editions keep their own behaviour: the demos stop after their
last mission, Valueware's title, Eggbert's direct quit, Blupi's goodbye screen, Blupi 2 and Eggbert 2's
intro and quit flows. Blupi 2 uses the SDL3 port's program for both SB2 editions; the Blupi 2 matching overlay
(`games/sb2/blupi`) is not compiled, as in the SDL3 port (its differences are code-generation spellings,
`docs/SB2.md`).

Not supported (recorded as `[OPEN]` in [docs/STATUS.md](docs/STATUS.md)): Speedy Eggbert 1 v1.0 and Speedy
Eggbert 2 Portuguese (data exist, no target), Reaktivniy Egbert (documentation only), and an SB2 demo (no
evidence that one exists).

## Renderers

Every renderer CNA offers on a platform is compiled into each program and chosen at start:

| Platform | Renderers (default first) |
|---|---|
| Linux | OPENGLES3, OPENGL33, SDLGPU, WEBGPU, FNA3D, SOFTWARE, HEADLESS, STUB |
| Windows | SDLGPU, DIRECTX9, OPENGL33, OPENGLES3 (needs ANGLE's `libEGL.dll`/`libGLESv2.dll` beside the program), FNA3D, SOFTWARE, HEADLESS, STUB |
| Web | WEBGL2, WEBGPU |
| Android | OPENGLES3, SDLGPU |
| macOS | SDLGPU, OPENGL33, WEBGPU, FNA3D, SOFTWARE, HEADLESS, STUB |
| iOS | SDLGPU, SOFTWARE |

`--renderer NAME` (or the environment variable `CNA_GRAPHICS_RENDERER`; in the browser `&renderer=NAME`
in the page address) chooses one, `--list-renderers` prints those compiled in. CNA never falls back on its
own: an unavailable renderer is an error. HEADLESS and STUB render nothing (CNA's test renderers): the game
runs, the window stays empty. SOFTWARE is CNA's CPU rasterizer; it has no window of its own on a windowing
platform, and CNA's documented attachment does not show its pixels (`cna_bugs.md` CNA-1), so the port gives
it a window and presents its back buffer there itself. The Display options screen shows the renderer in use.

## Options

All options of the SDL3 port work the same (`--help`): `--data`, `--user`, `--windowed`, `--fullscreen`,
`--scale N`, `--integer-scale`, `--color 8|16`, `--wide auto|off|W|A:B`, `--interpolate`,
`--present display|tick`, `--hd-scale N`, `--hd-pack DIR`, `--language CODE`, `--soundfont FILE`, the
multiplayer options and the test options (`--headless`, `--frames`, `--trace`, `--screenshot`, `--input`, …).
The CNA programs add `--renderer`, `--list-renderers` and, for tests, `--cna-present-check` (every presented
frame is read back from CNA's back buffer and compared with the uploaded frame; exit code 8 on a
difference).

Widescreen (`--wide`), higher-resolution images (`--hd-pack DIR --hd-scale 2|3|4`: re-drawn sprites at 2 to
4 times the original size, the game still computing in 640×480) and smooth motion (`--interpolate` with
`--present display`: 20 game ticks per second, the world interpolated at the display's rate, e.g. 144 Hz)
are the SDL3 port's features (`port/README.md`, `port/docs/HD.md`) and work with every renderer.

## Game data and saves

Never packaged. The player supplies their own copy; the programs only read it (`--data`), and write saves,
player files, user missions and settings into the user folder (`--user`, default: the platform's preference
folder, `Epsitec/Speedy Blupi CNA` etc.). A file there shadows the game's file of the same name.

- **Desktop:** as the SDL3 port: `--data`, the environment variable (`BLUPI_DATA`, `BLUPI2_DATA`,
  `BLUPI_EGGBERT_DEMO_DATA`, `BLUPI_EGGBERT_VALUE_DATA`, `BLUPI_DEMO_DATA`), the folder remembered in the
  settings, the program's folder, or on the first run a folder dialog (CNA's platform dialogs).
- **Android:** the app's first screen imports the game's folder (Storage Access Framework) into the app's
  private storage, once; each game has its own folder and user folder. `adb` can push data for development
  (`android/README.md`).
- **Web:** the page copies the chosen folder into the browser's IndexedDB (`web/README.txt`); saves stay
  there.
- **iOS:** copy the game's folder into the app's Documents folder with the Files app or the Finder (file
  sharing is enabled); the program finds it there (`apple/README.md`).

## Building

Prerequisites: CMake ≥ 3.25, Ninja, GCC ≥ 12 or Clang ≥ 15, the CNA checkout with its siblings
(`sharp-runtime`, `easy-gl`, `meta-gl` next to it) and submodules; Python 3. Shared checkouts are used when
present: `~/deps/libcna-FNA3D` (FNA3D at CNA's pin), `~/deps/wgpu-native-v29.0.1.1` (WEBGPU),
`~/deps/mbedtls-3.6.7` (wss://). The machine's shared compiler cache: `CCACHE_DIR=/rv/cnaccache
CCACHE_BASEDIR=/rv`. CNA's SDL build cache goes into the build tree (`cna-sdl/`), never into the CNA checkout.

```bash
# Linux
cmake -S cna_port -B build/cna-linux -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo \
      -DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache
cmake --build build/cna-linux --parallel 4
build/cna-linux/blupi-cna --data "<Speedy Blupi folder>"

# Web (emsdk 6.0.9)
source ~/emsdk/emsdk_env.sh
emcmake cmake -S cna_port -B build/cna-web -G Ninja -DCMAKE_BUILD_TYPE=Release \
      -DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache
cmake --build build/cna-web --parallel 4 --target cna_web_package
python3 build/cna-web/package/serve.py          # http://localhost:8080/

# Windows (MinGW-w64 from Linux; see docs/STATUS.md for what runs under Wine)
cmake -S cna_port -B build/cna-windows -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo \
      -DCMAKE_TOOLCHAIN_FILE=../../libcna/cna/cmake/toolchains/mingw-w64.cmake \
      -DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache
cmake --build build/cna-windows --parallel 4

# Android: see android/README.md (Gradle, NDK 29)
# macOS and iOS: see apple/README.md (Xcode, on a Mac)
```

## Tests

`ctest --test-dir build/cna-linux` with game data in `build/cna-data/<target>/` (`build/cna-data/README.txt`;
never packaged). Labels:

- `cna_unit` — PCM conversion and WAV reading, touch controls, program identity, renderers compiled in, the
  frame conversion's cost.
- `cna_golden` — the SDL3 port's golden traces (`port/tests/golden`, read only) replayed by the CNA programs
  with the SDL3 port's own check scripts: SB1 attract/tour/editor/effects at 16 and 8 bits in its five
  presentation modes, German, Eggbert, the Display options screen, rendering commands and scene checks, SB2
  attract/tour/editor for both editions at both depths (pause/resume, goodbye or direct quit, a user mission
  saved and played), and the three editions' attract modes.
- `cna_target` — one test per `targets.json` target: edition and language recognised, title, attract demo.
- `cna_crossport` — per target, the CNA and SDL3 programs' screens (title and play, 16 and 8 bits) byte for
  byte (needs `build/port-linux`).
- `cna_window` — per renderer, in a real window: every presented frame read back and compared with the
  uploaded frame (faithful 16/8 bits, 16:9, 2× images, interpolation, SB2), and the window's pixels captured
  from the X server compared with the game's frame. Run them on a private display:
  `../libcna/cna/tools/platform/run_gpu_tests_private.sh build/cna-linux -L cna_window`.
- `cna_repro` — the reproduction of `cna_bugs.md` CNA-1 (private display).

## Results in brief

On 2026-12-20 ([docs/STATUS.md](docs/STATUS.md) has the details and every open item):

- **Linux:** all 16 targets recognised and playing; every SDL3-port golden trace that has data here
  reproduced (65 tests); CNA and SDL3 programs' screens byte-identical per target; every renderer with
  pixels (OPENGLES3, OPENGL33, SDLGPU, WEBGPU, FNA3D, SOFTWARE) presents every frame exactly, in a real
  window, at 640×480, 16:9, with 2× images and interpolated; HEADLESS and STUB run.
- **Windows** (MinGW, under Wine): all 16 targets, traces identical to Linux; SDLGPU, DIRECTX9 (DXVK),
  OPENGL33, FNA3D and SOFTWARE present every frame exactly; OPENGLES3 needs ANGLE.
- **Web:** the five programs import a game folder, start, play and restart from IndexedDB with WEBGL2 and
  WEBGPU (Chrome).
- **Android:** APK with arm64-v8a and x86_64; the five games start and run on the emulator (OPENGLES3).
- **macOS, iOS:** prepared, not built (needs a Mac).
- **CNA defect found:** SOFTWARE in a caller-supplied window stays black (`../cna_bugs.md` CNA-1); the port
  presents SOFTWARE's frame itself.

## Limitations

See [docs/STATUS.md](docs/STATUS.md), "[OPEN] items".
