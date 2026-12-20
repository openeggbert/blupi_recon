# CNA port: status and results

[EVIDENCE] marks what was run and observed on 2026-12-20 on this machine (Linux x86_64, Debian 13, Ryzen 7 PRO
7840U with Radeon 780M, Mesa 25.0.7); [OPEN] what is not done or not known. Game data: the archived game
folders of WARC 200 (`build/cna-data/`, never packaged; `build/cna-data/README.txt`). No original executable
was run; the installed executables were only read (size and hash, for the installed language).

CNA: `ef352b6a03f8b403d9f73d28420b74192d29681f`; sharp-runtime `6f59d393`, easy-gl `6fde799a`, meta-gl
`90273513`; FNA3D `76a76cf` (CNA's pin); wgpu-native 29.0.1.1; emsdk 6.0.9; Android NDK 29.0.14206865.

## Builds

[EVIDENCE] Every target is served by one of five programs (README, "Programs"); a program is built per
platform. Legend: **T** built and the target itself run and checked; **P** built, the program run with
another target's data of the same program (the target's own data not run on that platform); **B** built
only; **—** not built.

| Target | Program | Linux | Windows (MinGW, under Wine) | Web (WEBGL2, WEBGPU) | Android (emulator, x86_64) | macOS | iOS |
|---|---|---|---|---|---|---|---|
| sb1/blupi/us | blupi-cna | T | T | T | P (French data, see Android) | — | — |
| sb1/blupi/de | blupi-cna | T | T | P | P | — | — |
| sb1/blupi/fr | blupi-cna | T | T | P | T (the archive folder holds all three; French was recognised) | — | — |
| sb1/blupi/demo | blupi-demo-cna | T | T | T | T | — | — |
| sb1/eggbert/en | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/de | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/es | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/fr | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/it | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/pt | blupi-cna | T | T | P | P | — | — |
| sb1/eggbert/demo | eggbert-demo-cna | T | T | T | T | — | — |
| sb1/eggbert/value | eggbert-value-cna | T | T | T | T | — | — |
| sb2/blupi/en | blupi2-cna | T | T | P | P | — | — |
| sb2/blupi/de | blupi2-cna | T | T | T | P | — | — |
| sb2/blupi/fr | blupi2-cna | T | T | P | P | — | — |
| sb2/eggbert/en | blupi2-cna | T | T | T | T | — | — |

The arm64-v8a Android libraries are built (B) and packed in the APK, not run. macOS and iOS: not built (no
Mac here; prepared, `apple/README.md`).

Build trees: `build/cna-linux` (GCC 14.2, RelWithDebInfo, 8 renderers), `build/cna-windows` (MinGW-w64 GCC 14,
RelWithDebInfo, 8 renderers), `build/cna-web` (emsdk 6.0.9, Release, 2 renderers; package in
`build/cna-web/package`), `build/cna-android` (Gradle; APK in `build/cna-android/app/outputs/apk/debug`).
Program sizes: Linux 8.3 MB stripped (124 MB with debug information), web 6.6–6.8 MB of wasm, Android
7.8–8.4 MB per library.

## Per target

[EVIDENCE] `ctest -L "cna_target|cna_crossport"` (headless) on Linux. Edition and installed language as the
program reports them; "screens = SDL3" means the CNA program's title (frame 100) and attract play (frame
1200) screenshots are byte-identical to the SDL3 port's at 16 and 8 bits.

| Target | Program | Edition recognised | Language pack | Title, then attract demo | Screens = SDL3 |
|---|---|---|---|---|---|
| sb1/blupi/us | blupi-cna | blupi | English (US) `us` (installed `us`) | pass | pass |
| sb1/blupi/de | blupi-cna | blupi | Deutsch `de` (installed `de`) | pass | pass |
| sb1/blupi/fr | blupi-cna | blupi | Français `fr` (installed `fr`) | pass | pass |
| sb1/blupi/demo | blupi-demo-cna | blupi (forced) | English (US) `us` (demo exe unknown to the catalog) | pass | pass |
| sb1/eggbert/en | blupi-cna | eggbert | English `en` (installed `en`) | pass | pass |
| sb1/eggbert/de | blupi-cna | eggbert | Deutsch `de` | pass | pass |
| sb1/eggbert/es | blupi-cna | eggbert | Español `es` | pass | pass |
| sb1/eggbert/fr | blupi-cna | eggbert | Français `fr` | pass | pass |
| sb1/eggbert/it | blupi-cna | eggbert | Italiano `it` | pass | pass |
| sb1/eggbert/pt | blupi-cna | eggbert | Português `pt` | pass | pass |
| sb1/eggbert/demo | eggbert-demo-cna | eggbert (forced) | English `en` | pass | pass |
| sb1/eggbert/value | eggbert-value-cna | eggbert (forced) | English `en` | pass | pass |
| sb2/blupi/en | blupi2-cna | blupi | English `en` | pass | pass |
| sb2/blupi/de | blupi2-cna | blupi | Deutsch `de` | pass | pass |
| sb2/blupi/fr | blupi2-cna | blupi | Français `fr` | pass | pass |
| sb2/eggbert/en | blupi2-cna | eggbert | English `en` | pass | pass |

[EVIDENCE] `ctest -L cna_golden` (65 tests, headless): every golden trace of the SDL3 port that has data here is
reproduced checkpoint for checkpoint (state and screen hashes) by the CNA programs:

- Speedy Blupi 1 US: attract (7,500 frames), tour (every menu screen, a walk in the hub), editor (a mission
  edited, saved and played), effects (probes: shield, cloud, notifications, network Blupis), at 16 and 8
  bits, each in native, historical `SetDecor` (`--reference`), re-rendered, display-rate, interpolated and
  16:9 modes (40 tests); German tour with `--language de` and with the German installation recognised
  (`tour16_de`); the Display options screen (state only, as the SDL3 port's test); every frame's rendering
  commands replayed on a second device (`--check-commands`) and the scene against `CDecor::Build`
  (`--check-scene`).
- Speedy Eggbert 1: attract at 16 bits.
- Speedy Blupi 2 and Speedy Eggbert 2: attract (every shipped demo 300–309 started and the wrap), tour
  (pause stops and resume advances the moving objects; Blupi 2's goodbye screen, Eggbert 2's direct quit at
  the title's quit button), editor (a user mission written into the user folder, mission info, play test,
  back to the editor), at 8 and 16 bits.
- The three editions: Eggbert demo attract (8 bits), Valueware attract (16 and 8), June 1998 Blupi demo
  attract (8).

Not covered by a golden trace with this data: the other languages' tours (no such goldens exist), SB1
missions beyond the demos, the tour and editor goldens of the editions (none exist).

## Renderers (Linux, real window on a private display)

[EVIDENCE] `ctest -L cna_window` through CNA's `tools/platform/run_gpu_tests_private.sh` (headless Weston, Xwayland
with the real GPU). `blupi-cna` with `sb1-blupi-us` data (and `blupi2-cna` with Eggbert 2), 100 game frames
each, every presented frame read back from CNA's back buffer (`--cna-present-check`, HiDef) and compared
with the uploaded frame; then the window's pixels captured from the X server (`xwd`) compared with the
program's own frame (`window_visible.sh`).

| Renderer | faithful 16-bit | faithful 8-bit | 16:9 view (854×480) | 2× images (1280×960) | interpolation, display rate | SB2 | window on screen |
|---|---|---|---|---|---|---|---|
| OPENGLES3 | 200/200 identical | 200/200 | 200/200 | 198/198 | 199/199 | 200/200 | 0 of 307,200 pixels differ |
| OPENGL33 | 200/200 | 200/200 | 200/200 | 198/198 | 201/201 | 201/201 | 0 differ |
| SDLGPU (Vulkan) | 200/200 | 200/200 | 201/201 | 200/200 | 201/201 | 200/200 | 0 differ |
| WEBGPU (wgpu-native) | 199/199 | 200/200 | 199/199 | 199/199 | 200/200 | 200/200 | 0 differ |
| FNA3D | 199/199 | 199/199 | 198/198 | 201/201 | 202/202 | 202/202 | 0 differ |
| SOFTWARE | 113/113 | 114/114 | 100/100 | 100/100 | 118/118 | 120/120 | 0 differ (the port's own presentation, `cna_bugs.md` CNA-1) |
| HEADLESS | runs, nothing to read back | runs | runs | runs | runs | runs | no window (by design) |
| STUB | runs, nothing to read back | runs | runs | runs | runs | runs | no window (by design) |

"200/200" = frames compared / frames identical. Presents per second with the readback: about 40 on the GPU
renderers (60 without), 22–24 on SOFTWARE (6 with 2× images), 160–180 on HEADLESS and STUB. The game ran
its 20 ticks per second in every case. "Window on screen": the window's 640x480 client area captured from the
X server against the program's own frame (`cna_window_visible_*`), of 307,200 pixels.

## Web

[EVIDENCE] `build/cna-web` (emsdk 6.0.9, Release; WEBGL2 and WEBGPU compiled in), packed with
`--target cna_web_package` into `build/cna-web/package` (65 MB: five programs of 6.6–6.8 MB wasm each, the
SoundFont, page, loader and licences; no game data). Checked with `tests/web_check_cna.mjs` (a derivative of
the SDL3 port's `port/tools/web_check.mjs`) in Chrome 155 (headless, GPU through ANGLE on Vulkan,
`--gpu`; this machine's headless Chrome offers no WebGL through SwiftShader), on a private display: each
program imports its game folder into IndexedDB through the page, starts, draws its title screen, and after
a reload starts again from the stored files.

| Program | Data | WEBGL2 | WEBGPU |
|---|---|---|---|
| `blupi-cna` | `sb1-blupi-us` | title, attract demo after 60 s, reload: pass | title, reload: pass |
| `blupi2-cna` | `sb2-eggbert-en`; final run `sb2-blupi-de` (recognised as Deutsch) | pass (attract demo in play) | pass |
| `eggbert-demo-cna` | `sb1-eggbert-demo` | pass | pass |
| `eggbert-value-cna` | `sb1-eggbert-value` | pass | pass |
| `blupi-demo-cna` | `sb1-blupi-demo` | pass | pass |

Screenshots and logs: `build/cna-web/check-webgl2/`, `build/cna-web/check-webgpu/`; the final run with the
last code, `build/cna-web/final-WEBGL2/` and `final-WEBGPU/`: all five programs pass with both renderers. [OPEN] Firefox and Safari
not run; sound in the browser not listened to (CNA: no sound before the first user gesture, 70–130 ms
latency); multiplayer in the browser not tested.

## Android

[EVIDENCE] `cna_port/android`, `./gradlew assembleDebug` (AGP 8.7.3, NDK 29.0.14206865, CMake 4.1.2; renderers
OPENGLES3 and SDLGPU compiled in): `build/cna-android/app/outputs/apk/debug/app-debug.apk`, 115 MB — the five
game libraries (7.8–8.4 MB each) and CNA's `libSDL3.so`/`libSDL3_mixer.so` for arm64-v8a and x86_64, the
SoundFont and the licences; no game data.

Run on the Android emulator (AVD `galaxy-test`, Android 35, x86_64, `-gpu swiftshader_indirect`, no window;
`tests/android_emulator_check.sh`): each game's archived folder copied into the app's private files folder
(where `SetupActivity` imports it), the game started through `SetupActivity`'s development route for 400
frames, a screenshot after 12 s.

| Game | Library | Renderer | Language | Result |
|---|---|---|---|---|
| Speedy Blupi 1 | `libmain.so` | OPENGLES3 (OpenGL ES 3.0, SwiftShader) | Français (the archive folder holds all three executables; the first found decides) | title shown; see note |
| Speedy Eggbert 2 | `libblupi2.so` | OPENGLES3 | English | title, 400 frames in 20.5 s (617 presents) |
| Speedy Eggbert Demo | `libeggbert_demo.so` | OPENGLES3 | English | title "Version 1.0 / D E M O", 400 frames in 20.3 s |
| Speedy Eggbert SE Valueware | `libeggbert_value.so` | OPENGLES3 | English | title "Version 1.0 / VALUEWARE", 400 frames in 20.2 s |
| Speedy Blupi Demo 1998 | `libblupi_demo.so` | OPENGLES3 | English (US) | title "Version 0.8 / DEMO", 400 frames in 20.2 s |

Note: in the first game started after the emulator booted, Android destroyed and recreated the activity
after 3 s (`onPause`, `onDestroy`, as a configuration change of the freshly booted system would), and the
game quit as it does on window close. This happened again in the final run (90 presents in 3.5 s), and
Speedy Blupi 1 started a second time in the same session ran its full 400 frames (728 presents in 20.3 s),
title screen as on the desktop. The other four games: 400 frames each in 20.2–20.6 s.

[OPEN] Not run on a physical device; arm64-v8a libraries built, not run. SDLGPU on Android not run (CNA
does not qualify it). The touch controls appear in play only and were not exercised by input; the import
screen's folder picker (Storage Access Framework) was not driven by the test (the development route copies
the data instead). The share sheet for a multiplayer room is not available (above).

## Windows

[EVIDENCE] `build/cna-windows`: cross-built on Linux with MinGW-w64 GCC 14 (CNA's
`cmake/toolchains/mingw-w64.cmake`), eight renderers compiled in (SDLGPU, DIRECTX9, OPENGL33, OPENGLES3,
FNA3D, SOFTWARE, HEADLESS, STUB): `blupi-cna.exe`, `blupi2-cna.exe`, `eggbert-demo-cna.exe`,
`eggbert-value-cna.exe`, `blupi-demo-cna.exe`, with `SDL3.dll`, `SDL3_mixer.dll` and the MinGW runtime DLLs
beside them (CNA's `cna_deploy_runtime`). Run under Wine 10.0 only; never on real Windows.

Per target (`tests/windows_targets_check.sh`, headless): all 16 targets pass (edition and language recognised,
title, attract demo), and the per-frame trace (state hash and screen hash of 1,500 frames) of every target is
identical to the Linux build's.

Per renderer (`tests/windows_wine_check.sh`, `blupi-cna.exe` in a 640x480 window on a private display, 100
game frames, `--cna-present-check`):

| Renderer | Under Wine | Result |
|---|---|---|
| SDLGPU | CNA's DXVK prefix (`~/.wine-cna-d3d11`) | 199 frames compared, 0 differ |
| DIRECTX9 | DXVK (`scripts/run-wine-dxvk9.sh`, with its DXVK gate) | 197 frames compared, 0 differ |
| OPENGL33 | Wine's OpenGL on the host's Mesa | 198 frames compared, 0 differ |
| FNA3D | DXVK prefix | 199 frames compared, 0 differ |
| SOFTWARE | the port's own presentation (`cna_bugs.md` CNA-1) | 114 frames compared, 0 differ |
| HEADLESS, STUB | — | run (no pixels) |
| OPENGLES3 | — | does not start: "Could not initialize OpenGL / GLES library" |

[OPEN]
- **OPENGLES3 on Windows** needs ANGLE's `libEGL.dll` and `libGLESv2.dll` next to the program (Windows has no
  OpenGL ES driver; CNA lists OPENGLES3 for Linux and Android only). Not supplied; the renderer is compiled
  in and reports the error above when chosen.
- **SDLGPU on Direct3D 12 under Wine**: in CNA's vkd3d-proton prefix (`scripts/run-wine-vkd3d.sh`) the
  program crashed with a null read inside Wine's own `wined3d.dll` right after vkd3d-proton initialised; in
  the DXVK prefix it runs. Which SDL GPU backend ran there was not determined. Not a CNA defect by this
  evidence (the fault is in a Wine DLL), so not in `cna_bugs.md`.
- **Real Windows**: not run (no Windows machine here). MSVC build not tried.
- The window's pixels were not captured from the screen under Wine (only CNA's back buffer was read back).

## macOS and iOS

[OPEN] Prepared (CMake, `apple/Info.iOS.plist.in`, `apple/README.md`), not built: CNA's Apple builds need a
Mac with Xcode, which this environment does not have. To be built by the owner on a Mac (iPhone 13).

## Regression of the existing builds (nothing outside `cna_port/` changed)

- [EVIDENCE] `git status`: every change is a new file under `cna_port/` or the new `cna_bugs.md`; no file of
  `src/`, `games/`, `port/`, `freeapi/`, `tools/`, `targets.json`, certificates or oracle inputs is modified.
  The CNA checkout and its siblings, FNA3D, Free API and Free Direct have no changes (CNA's and meta-gl's
  untracked `.cache/` existed before this work).
- [EVIDENCE] **SDL3 port** (`build/port-linux`, unchanged sources): the full suite, 305 tests, with game data.
  Before the CNA work: 292/305 — the 13 failures were data, not code: the archived Speedy Eggbert 2 folder
  carries a user mission (`DATA/u001-001.blp`, editor goldens) and the archived Eggbert demo lacks the
  installer's `INFO001.BLP`/`TIME.BLP` (attract golden). With the corrected test-data views
  (`build/cna-data/README.txt`): 304/305, and the one remaining (`launcher_discovery_sb2_eggbert`, which
  hard-links the data elsewhere and so broke on relative symbolic links) passes with hard links; every SB2
  test was then run again: 147/147.
- [EVIDENCE] **Free API / FreeDirect** (`build/freeapi-linux`, Speedy Blupi 1): builds; its presentation
  test (`blupi_presentation_test`) passes (0 mismatched pixels in every case); the game started in an
  isolated copy of the data (`build/freeapi-linux/smoke`) showed its title screen and was stopped after 8 s.
- [OPEN] **Matching build**: `tools/verify.py` needs the historical toolchains in `C:\tools`, which this
  Linux machine does not have; not run. No input of the matching build changed (above).
- Desktop session: `blupi-cna` ran on the owner's Wayland desktop for 176 s at 143 presents per second
  (the display's rate) with 3,517 game frames (20 per second), and quit cleanly.

## Processor time (0.1.0 after the two savings, 2026-12-20)

[EVIDENCE] Speedy Blupi 1 US, 640×480 window on a private display refreshing about 39 times a second,
OPENGL33, Ryzen 7 PRO 7840U, processor time of the whole process in percent of one core. The machine is
shared with other agents: the same run repeated spreads by 1–2 points.

- The game itself is cheap: a tick under 0.005 ms, the composition of a frame 0.09–0.10 ms
  (`--verbose`); 800 ticks without a window take 0.4 s of processor time, loading included.
- **Unchanged frames.** The host converted and uploaded every frame handed over, although the launcher
  presents at the display rate and the game changes its frame at most 20 times a second (more often only
  with smooth motion or a moving cursor). An equal frame is now recognised (`memcmp`) and drawn from the
  texture already uploaded. On the title screen 1 of 1,563 frames was uploaded; in a run that ends in the
  attract demo, 476 of 2,947 (smooth motion: 805 of 2,896).
- **Waiting.** CNA has no blocking wait for events, and the host slept in slices of 2 ms with a CNA frame
  after each: about 500 CNA frames a second while waiting for a tick. Slices of 10 ms cut that to about
  100; the audio queue (70 ms) stays fed, and the last frame of a wait still runs at the tick's deadline.

| Run | SDL3 port | CNA before | CNA after |
|---|---|---|---|
| Title screen, display rate, 40 s | 6.6 %, 7.2 % | 8.6 % | 7.5 % |
| Title screen, once per tick (`--present tick`), 40 s | 4.7 %, 4.9 % | 9.1 % | 6.9 %, 5.6 % |
| Attract demo (s 52–72), display rate | 11.2 % | 11.9 %, 9.7 %, 9.6 % | 8.8 %, 9.3 %, 9.0 % |
| Attract demo, once per tick | 6.9 % | 8.5 %, 9.5 %, 10.0 % | 7.2 %, 8.1 %, 8.0 % |
| Attract demo, smooth motion | — | 9.8 % | 9.6 % |
| No GPU (HEADLESS), no vsync, 40 s | — | 24.4 % at 176 presents/s (1.39 ms each) | 23.5 % at 196 presents/s (1.20 ms each) |

The MIDI music is not what remains: without a SoundFont the title screen costs 4.6 % (SDL3) and 5.5 %
(CNA) instead of 4.8 % and 5.6 %. After both changes: Linux 102 headless and 56 windowed tests pass (every
presented frame equal to the uploaded one); Windows under Wine, every renderer that presents, 0 frames
differ; web (WEBGL2, five programs with the attract demo) passes; the Android build succeeds (not run on
the emulator again).

## What the tests compare, and what they do not

- The golden traces are the SDL3 port's (`port/tests/golden`), recorded from the SDL3 port, whose frames
  matched the historical rebuild in its own oracle runs (`port/docs/ORACLE.md`). The CNA programs replay
  them headless: the same simulation state and screen hashes prove that the CNA build compiles and runs the
  same game code; they are not a comparison with an original executable, and headless runs do not touch
  CNA's presentation.
- CNA's presentation is checked separately, per renderer, in a real window: every presented frame read back
  from CNA's back buffer equals the uploaded frame (1:1 sizes), and the window's pixels captured from the X
  server equal the program's own frame. Scaled presentation (non-whole factors, "sharp" scaling) is not
  pixel-compared (sampling at fractional scales legitimately differs by renderer).
- Audio: the mixer and synthesizer are the SDL3 port's code; the resampler of the sound buffers is new
  (linear) and unit-tested, but the output is not compared with the SDL3 port's or with the original's.
  Audio playback is exercised in every windowed test (CNA's dummy audio driver), not listened to.
- Input: the event translation is the SDL3 port's logic over CNA's events; it is exercised by the windowed
  runs, scripted input (`--input`) and the unit tests, not by a recorded human session.

## [OPEN] items

- **SB2 demo.** No Speedy Blupi 2 or Speedy Eggbert 2 demo build is known. The repository has none (docs,
  history, targets); SB2's source carries `_DEMO`/`_VALUE` arms that were never compiled. WARC 200 (the
  Google Drive game archive) and its readme list none. WARC 193 holds eGames' Speedy Eggbert 2 page
  (web.archive.org snapshot of 2010-06-26) advertising "Speedy Eggbert 2 for FREE download" and linking
  `egames.com/game/download/speedy+eggbert+2.html`; the download itself is not archived. Missing: the file
  that page offered (and whether it was a separate demo build or the full game in a trial wrapper), its
  hash, and any reconstructed source for it. No product or target was added.
- **Speedy Eggbert 1 v1.0** (six languages) and **Speedy Eggbert 2 Portuguese** exist in WARC 200 but are not
  targets (`targets.json`); not supported by the port (user decision 2026-12-20).
- **macOS, iOS**: not built here (above).
- **SOFTWARE's own window**: CNA's documented attachment shows nothing (`../../cna_bugs.md` CNA-1); the port
  presents SOFTWARE's back buffer itself.
- **Android share sheet** (multiplayer room link): the SDL3 port reaches it through SDL's JNI environment;
  the CNA host has no public equivalent yet (`can_share()` is false on Android).
- **Multiplayer**: the SDL3 port's multiplayer code is compiled into every CNA program (LAN, Internet,
  Free Direct server, wss:// with Mbed TLS) but not tested in the CNA port.
- **Android background**: the multiplayer keep-alive is told when the app goes to the background only after
  CNA's event poll returns (CNA delivers the lifecycle events there); the SDL3 port used an SDL event watch.
