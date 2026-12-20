# CNA port on Android

A Gradle project around the CNA port's CMake build (`../CMakeLists.txt`), derived from the SDL3 port's
`port/android`: the same importer (`SetupActivity`, `GameFolder`) and activities, one process per game.
Application id `com.openeggbert.speedyblupi.cna`, so it installs beside the SDL3 port's app.

| Activity | Library | Game |
|---|---|---|
| `BlupiActivity` | `libmain.so` | Speedy Blupi 1 / Speedy Eggbert 1 (import `files/game`, user `files/sb1`) |
| `Blupi2Activity` (process `:sb2`) | `libblupi2.so` | Speedy Blupi 2 / Speedy Eggbert 2 (`files/game2`, `files/sb2`) |
| `EggbertDemoActivity` (`:egdemo`) | `libeggbert_demo.so` | Speedy Eggbert Demo (`files/game-eggbert-demo`) |
| `EggbertValueActivity` (`:egvalue`) | `libeggbert_value.so` | Speedy Eggbert SE Valueware (`files/game-eggbert-value`) |
| `BlupiDemoActivity` (`:bldemo`) | `libblupi_demo.so` | Speedy Blupi Demo, June 1998 (`files/game-blupi-demo`) |

Differences from the SDL3 port's app (each named in the file):
- SDL3 is CNA's (built by CNA as `libSDL3.so`); its Java glue comes from CNA's vendored SDL
  (`third_party/SDL/android-project`).
- Every activity passes `--data` and `--user` (the CNA host searches no Android folder itself).
- `GameFolder` also recognises the Speedy Eggbert Demo by `SpeedyEggbertDemo*.exe` (an archived copy of the
  demo whose `WCSUP.DLL` was renamed), besides `WCSUP.DLL`.
- OpenGL ES 3 (CNA's Android renderer OPENGLES3; SDLGPU is compiled in as well, unqualified by CNA).

## Build

Requirements: JDK 17 or 21, the Android SDK with NDK 29 (`29.0.14206865`) and its CMake 4.1.2, the CNA
checkout (`blupi.cna.dir`, default `../../../../libcna/cna` from this folder) with its submodules, and
Mbed TLS 3.6.7 (`blupi.mbedtls.dir`, default `~/deps/mbedtls-3.6.7`). Output goes to
`build/cna-android/` of the repository.

```bash
cd cna_port/android
export CCACHE_DIR=/rv/cnaccache CCACHE_BASEDIR=/rv
./gradlew assembleDebug                              # arm64-v8a and x86_64
./gradlew assembleDebug -Pblupi.abis=x86_64          # an emulator only
```

The APK: `build/cna-android/app/outputs/apk/debug/app-debug.apk`. A release build (`assembleRelease`) is
signed when `~/.android/speedy-blupi-cna-release.properties` (or `-Pblupi.signing=FILE`) describes a
keystore; the key never enters the repository.

## Run

Install the APK, start "Speedy Blupi (CNA)", choose the folder of the installed game (the one with DATA,
IMAGE08, IMAGE16 and SOUND, or a folder above it); its files are copied into the app once. Game data is
never part of the APK.

Development: push a game folder with adb into the app's external files folder, e.g.
`adb push "<Speedy Blupi>" /sdcard/Android/data/com.openeggbert.speedyblupi.cna/files/game`, and pass options
with `adb shell am start -n com.openeggbert.speedyblupi.cna/.SetupActivity --es game sb1 --es args "--verbose"`.

Controls: the SDL3 port's touch layout (joystick on the left; jump, fire and pause on the right; the editor's
arrow pad), any other finger as the mouse, the on-screen keyboard for names, gamepads, Back as Escape.
