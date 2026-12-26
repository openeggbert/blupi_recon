# Speedy Blupi and Speedy Eggbert: modern CNA port

Speedy Blupi and Speedy Eggbert, the first and the second game, written anew in
C++23: the same games, tick for tick, in code as one would write a 2D platformer
today. Both run on the same code; what the first game does differently is said in
one place (`Rules` in `src/data/game_data.h`) and in its own data files. The
demos and the value edition of 1998 are included in the same way. Things in the world are
entities with their own behaviour, Blupi is a state machine, and what used to be
some 150 tables of bare numbers are named animations, tiles and screens in data
files. The picture, the sound and the controls come from
[CNA](https://github.com/libcna/cna).

It needs the installed original for its pictures, sounds and missions. None of
that is in this repository.

The other CNA port, [cna_port/](../cna_port/README.md), runs the reconstructed
historical source itself on CNA. This one has code of its own. From the rest of
the repository, which it never changes, it takes TinySoundFont and the SoundFont
(`port/third_party`), and for its tests the historical source (`src/`, `games/`)
and the network code of the SDL3 port (`port/common/net`). The program calls
itself `blupi-modern`, the name this port had while it was a repository of its own.

Where the work stands: [docs/STATUS.md](docs/STATUS.md). Where it knowingly
differs from the original: [docs/deviations.md](docs/deviations.md).

## How it is put together

| Folder | What |
|---|---|
| `src/core`, `src/data`, `src/entity`, `src/player`, `src/world`, `src/sim` | The rules of the game: whole numbers only, 20 ticks a second, no graphics, no sound, no files |
| `src/files` | The file formats of the original: missions, saved games, pictures, sounds, films |
| `src/editor` | The mission editor of the game |
| `src/render` | What to draw, as a list; a renderer on the processor for tests and pictures |
| `src/audio` | Sounds mixed as the sound card of the original did it; MIDI music with a SoundFont |
| `src/game` | The whole game without a window: screens, players, demos, settings |
| `src/net`, `src/net_enet` | What players tell each other, and how it gets there |
| `data/sb1`, `data/sb2` | Everything that was a table: entities, Blupi's animations, tiles, screens, editor tools, texts; one folder for each game |
| `app` | The program: a window, textures, a sound stream and controls of CNA around `src/game` |
| `tests` | The historical game code, compiled unchanged, played side by side with the new one |
| `tools` | Pictures of the game without a window; how the data files were first made |

Everything but `app` is a plain library without CNA, so it can be tested
without a window or a sound card.

## Building

From the root of the repository:

```
cmake -S cna_modern_port -B build/cna-modern-linux -G Ninja \
      -DCMAKE_CXX_COMPILER_LAUNCHER=ccache -DCMAKE_C_COMPILER_LAUNCHER=ccache
cmake --build build/cna-modern-linux --parallel 8
ctest --test-dir build/cna-modern-linux --output-on-failure
```

The tests need installed games in `build/cna-data/<game>/`, as those of
`cna_port` do (Speedy Eggbert 2 and Speedy Blupi can be elsewhere:
`-DBLUPI_SB2_DATA=`, `-DBLUPI_SB1_DATA=`). They are only read. CMake warns of
each game that is not there, and its tests are left out. With all of them, a
built `free-direct-server` (`-DBLUPI_ROOM_SERVER=`) and a system that allows
network namespaces there are 39 tests: `ctest -N` counts them.
`-DBLUPI_TESTS=OFF` builds without tests.

The program itself is built with `-DBLUPI_APP=ON`. CNA is not compiled again
for it: it is taken from a finished build that contains `CNA/libcna.so`
(`-DBLUPI_CNA_BUILD=`, by default that of `cna-ui` beside the CNA checkout),
with the headers of the CNA checkout (`-DBLUPI_CNA_ROOT=`, by default
`../../libcna/cna` from the root of the repository). Where there is no such
build, `-DBLUPI_BUILD_CNA=ON` compiles CNA here.

For Windows it is built on Linux with MinGW-w64 and tested with Wine; CNA is
compiled with it, which takes long the first time:

```
cmake -S cna_modern_port -B build/cna-modern-windows -G Ninja -DCMAKE_CXX_COMPILER_LAUNCHER=ccache -DCMAKE_C_COMPILER_LAUNCHER=ccache \
      -DCMAKE_TOOLCHAIN_FILE=$PWD/../../libcna/cna/cmake/toolchains/mingw-w64.cmake \
      -DCMAKE_EXE_LINKER_FLAGS=-static -DCMAKE_CROSSCOMPILING_EMULATOR=wine -DBLUPI_APP=ON -DBLUPI_BUILD_CNA=ON
cmake --build build/cna-modern-windows --parallel 8
ctest --test-dir build/cna-modern-windows --output-on-failure
```

`blupi.exe`, `SDL3.dll` and `SDL3_mixer.dll` belong together. Players are kept
in `%APPDATA%\blupi-modern` there.

## Playing

```
build/cna-modern-linux/blupi --game <folder of an installed Speedy Eggbert 2>
build/cna-modern-linux/blupi --game <folder of an installed Speedy Blupi> --edition blupi1-us
```

`--help` lists the rest: the edition (`--edition blupi-fr`; also `blupi1-demo`,
`eggbert1-demo` and `eggbert1-value`), where players and
saved games are kept (`--user`), instruments for the music (`--sound-font`, a
`.sf2` file; the original left that to the sound card), `--wide` to see more of
the world in a wide window, `--smooth` for motion between the 20 steps a second
of the game, `--net host[:port]` and `--port` for games of several players (one
player opens a session; the others find it on the local network, or give that
computer's address), `--server` for playing over the Internet through a room of
a Free Direct server, and `--room` with the name of that room (F8 copies the
name of the room one is in; the others copy it too, and find the room in the
list of connections). The SDL3 port and the other CNA port can be in the same
session. That needs ENet (`-DBLUPI_ENET_ROOT=`, by default `~/deps/enet`), and
`wss://` needs Mbed TLS 3.6 (`-DBLUPI_MBEDTLS_ROOT=`). F11 switches to the whole screen, F10 the wide picture, F9 smooth
motion. With `BLUPI_TRACE=1` in the environment the program says on its error
output which screens it opens and what the mouse and keys do.

Without a window:

```
build/cna-modern-linux/blupi_shots <installed original> <folder> ["tick 2 key enter ... shot name"]
```

writes pictures (and with `wave name` what is heard) to files. `BLUPI_EDITION`
in the environment says which edition it is, by the names of `--edition`.

## Comparing with the original

The historical sources are compiled as they are and given the same keys,
clicks and random numbers as the new code:

- `build/cna-modern-linux/tests/compare_ticks` — every tick of play: the whole state of the
  world, every sound and every drawing call. `--arenas N` plays random missions
  full of everything, `--cheats` types cheats, `--saves` saves and loads in
  both and across.
- `build/cna-modern-linux/tests/compare_editor` — every click in the editor, and the saved
  mission byte for byte.
- `build/cna-modern-linux/tests/compare_screens` — the whole game with its menus: random clicks,
  keys, letters and game pads; screens, pictures, sounds, music and written
  files.
- `build/cna-modern-linux/tests/compare_network` — two to four players (`--players`) in one
  mission, all of them once in the old game and once in the new: every tick of
  all worlds and every packet.

The same with `_sb1` at the end is for the first game. The menus are compared
for the other editions as well (`compare_screens_sb2_blupi`,
`compare_screens_sb1_eggbert`, `compare_screens_sb1_accents`), and everything
once more with the sources of the demos and the value edition
(`..._blupi_demo`, `..._eggbert_demo`, `..._eggbert_value`).

`tools/convert_texts.py --check` compares the texts with the resources of the
original programs, `tests/films.sh` the films with what ffmpeg makes of them.

`build/cna-modern-linux/tests/play_together` and `build/cna-modern-linux/tests/meet_ports` are not comparisons:
they lead two to four games through the screens into a common mission — in one
program, by UDP, in a room of a Free Direct server (`tests/with_server.sh`
starts one), and with the unchanged network code of the SDL3 port
(`port/common/net`, also used by `cna_port`) on one side. `tests/two_computers.sh` does it on two computers with
a cable between them, made of network namespaces, if wanted with delay and
loss. `tests/meet_program.sh` lets the new game play with the real program of
that port. `tests/virtual_pad.py` is a game pad for trying the program.

## Licence

GPLv3: the GNU General Public License, version 3 (`GPL-3.0-only`), see
[../LICENSE](../LICENSE). What comes from elsewhere is listed in [NOTICE.md](NOTICE.md).
