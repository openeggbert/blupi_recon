# Where the work stands

Kept current so that anybody can continue. Last update: 2026-12-26.
Until that day this port was a repository of its own, `blupi-modern`.

## Goal

Speedy Blupi and Speedy Eggbert, both parts, rewritten in modern C++ on top of
CNA, behaving exactly like the originals. Verified against the reconstructed
historical source of this repository (`src/`, `games/`), which is only read,
never changed.

## Order of work

| Step | State |
|---|---|
| 1. Oracle: the historical code compiled as a test reference | done, for both games and their other editions |
| 2. World model, missions, saved games, editor | done |
| 3. Simulation, every tick equal | done |
| 4. Picture, sound, controls, menus on CNA | done, see "The program" |
| 5. Smooth motion, wide picture | done |
| 5. Several players, also with the SDL and CNA ports and through a server | done, see "Several players" |
| 5. The first game, with all its editions and languages | done |
| 6. The demos and the value edition of 1998 | done |
| 6. Films | done, see "Films" |
| 6. Windows | done as far as Wine can tell, see "Windows" |

## How to build and compare

See the README. On this machine the shared compiler cache is used, from the
root of the repository:

```
export CCACHE_DIR=/rv/cnaccache CCACHE_BASEDIR=/rv
cmake -S cna_modern_port -B build/cna-modern-linux -G Ninja -DCMAKE_CXX_COMPILER_LAUNCHER=ccache -DCMAKE_C_COMPILER_LAUNCHER=ccache -DBLUPI_APP=ON
cmake --build build/cna-modern-linux --parallel 8
ctest --test-dir build/cna-modern-linux --output-on-failure
```

`ctest` runs 39 checks in about a minute (`-j6`), under Wine in two.

## What was compared

Every number below is a comparison of the unchanged historical code with the
new one that ended without a difference (2026-12-25).

| What | Second game | First game |
|---|---|---|
| Shipped missions, state every tick | 14 million ticks | 2 million ticks |
| Random arenas, state every tick | 3.1 million ticks | 3.4 million ticks, also with cheats |
| Drawing calls | in 2 million ticks | in all of these ticks |
| Editor: state after every click, and the saved file | 600 000 clicks | 640 000 clicks |
| Saved games, written by one and read by the other | both ways | both ways |
| The whole game with its menus | 1.9 million events | 1.1 million events |
| Two players in one mission, every tick and packet | 2 million ticks | 1.3 million ticks |
| Three players | 1.2 million ticks | |
| Four players | 3.1 million ticks | 3.1 million ticks |

The locked editions, each against its own historical sources:

| What | Speedy Blupi Demo (June 1998) | Speedy Eggbert Demo | Speedy Eggbert Value |
|---|---|---|---|
| Shipped missions | 190 000 ticks | 190 000 ticks | 330 000 ticks |
| Random arenas, also with cheats and saved games | 1.1 million ticks | 1.1 million ticks | 1.1 million ticks |
| The whole game with its menus | 300 000 events | 140 000 events | 120 000 events |

The menus were also compared for Speedy Blupi 2 in English, German and French,
Speedy Blupi in English, German and French, and Speedy Eggbert in English,
German, Spanish, French, Italian and Portuguese (90 000 to 140 000 events
each).

`compare_screens` gives both games the same clicks, keys, typed letters, cheat
words and game pads, and compares after every event and every tick: the
screen, the drawing calls, the small picture of the mission, sounds, the state
of the music, the volume settings, the mouse pointer, and every file written
(players, missions, exported missions; saved games by size, their content is
covered by `compare_ticks --saves`). It reached every screen except those for
several players.

Where a comparison itself looks away, and why, is written at each place in the
tests.

## The first game

It runs on the same code. Its data are in `data/sb1`, made by the scripts in
`tools/` from its own historical tables; what it does differently in what both
games have is in `Rules` (`src/data/game_data.h`), filled for it in
`GameData::sb1()`. Its editor has the tools of the second game in other menus
(`tools/derive_sb1_editor.py`).

The demos and the value edition of 1998 are `Release` in `Rules`; what differs
in their screens lies in `data/sb1/trial` (locked buttons), `data/sb1/demo` and
`data/sb1/june_1998`, laid over the files of the full game.

## The program

**Test runs must be silent** (`SDL_AUDIO_DRIVER=dummy SDL_AUDIODRIVER=dummy`): on
the private display SDL and Wine find no sound server and open the sound card
itself, past the volume of the system.

`app/` is some 900 lines around `blupi::Game`: `App` (the CNA game: 20 ticks a
second on its own clock, pictures as often as the screen shows them),
`Painter` (draw list to textures and sprite batch; the small picture of a
mission and the fitting to the window through render targets), `Controls`
(keyboard, mouse, game pads, typed letters) and `SoundOut` (one stream fed
from the mixer and the synthesizer of `src/audio`).

It was run on the owner's desktop (GNOME, Wayland) and, with clicks from a
script, on a private display, with the OpenGL ES renderer of CNA, both games.
What is heard was checked by writing the stream to a file (`blupi_shots ...
"wave name ..."`).

A game pad was tried with one that is not there (`tests/virtual_pad.py`): the
game offers it in the settings; walking with stick and cross, and jumping, work.
A real one was not at hand.

Not checked: the web, Android, macOS.

## Films

`src/files/film.*` reads AVI files and decodes Microsoft Video 1 (8 and 16
bits), Cinepak, Microsoft RLE and uncompressed pictures; `src/game/film_show.*`
runs one with its sounds. `ctest -R films` compares every picture with what
ffmpeg makes of the same file: films that ffmpeg wrote, and films of random
commands (`tests/random_film.py`) for what no encoder writes. The same was done
with 23 films by the same makers, 14 of them of Planet Blupi (`tests/films.sh
<program> <films>`). All are equal to the last bit. When which film is shown and what ends
it is part of `compare_screens`.

**The films of these games themselves were not at hand.** No installed copy and
no disc image here contains any. If one of them uses another format (Indeo was
usual then), it is skipped like a missing film.

## Several players

- A mission: compared with the original, see above, also with packets lost.
- The lobby speaks the bytes of the original (`src/net/lobby.*`) but was not
  compared with the original lobby event by event. `tests/together.h` leads two
  games through the screens (connection, session, lobby, mission, one leaving).
- `src/net_enet` carries the messages as the SDL3 port and `cna_port`
  do (ENet, their envelope, their discovery, their content number).
  `tests/meet_ports` joins the new game with the ports' own unchanged network
  code. `tests/meet_program.sh` joins it with the real program of the SDL port,
  each side holding the session once, in both games; that is not part of
  `ctest` because it needs the built port and takes two minutes:

  ```
  cna_modern_port/tests/meet_program.sh build/cna-modern-linux second "127 434"
  cna_modern_port/tests/meet_program.sh build/cna-modern-linux first "127 431"
  ```
- Through a Free Direct server: `src/net_enet/room_*`, with WebSockets of its own
  and Mbed TLS for `wss://`; packets that may be lost go by UDP as the ports
  send them. Tested with a server on this computer (`tests/with_server.sh`), by
  itself and with the ports' code, with and without UDP. **The public server was
  not used for tests.**
- Two computers: `tests/two_computers.sh` makes two with a cable between them
  (network namespaces), also with 60 ms delay and 8 % loss. Two real ones were
  not at hand.

**ENet's throttle is switched off** (`enet_peer_throttle_configure`, on both
sides of a link through the command that ENet has for it, so also in a port at
the other end). When the delay of a link grows, ENet drops messages that need
not arrive, in a fixed pattern. Measured in a game of four under load: one
player got none of some 330 moves of another, who stood still for him.
`tests/restless_link.cpp` has a link that loses nothing but changes its delay;
before, a third of the moves was missing there. Between two of the ports the
throttle still works; their code was not touched.

Whoever has asked a holder for his session now takes leave. The holder has eight
places and kept each asker for some seconds more, as the ports do.

Two sessions of the ports' code in one program must not be used from two
threads: a port that joins does the work of all sessions of its program
(`ServiceAll`). `tests/meet_ports.cpp` locks it for that reason.

## Windows

Built on Linux with MinGW-w64 (GCC 14) in `build/cna-modern-windows/`; how is
in the README.
`blupi.exe` was built with CNA (OpenGL 3.3 and the software renderer) and run in
a window under Wine: menus, a mission, the editor, a film, the game pad,
folders with accents in their names. A long script of `blupi_shots` gives the
same pictures and the same sound there as on Linux, byte for byte.

The whole list of tests runs under Wine, with the historical code compiled for
Windows as well, and passes; `two_computers` gives each computer a Wine of its
own (`tests/wines` in the build folder, 1.4 GB each; they are kept so that they are not
written anew every time). A Linux and a Windows program were also led into one mission, each holding
the session once, over a cable with 40 ms delay and 5 % loss. It was never run
on a real Windows.

All of this was done before the port moved into this repository. After the move
(2026-12-26), which changed paths only, `blupi_shots` and the tests were built
again and 37 of the 39 passed under Wine; the two of `two_computers` were left
out, and `blupi.exe` was only configured, not built.

## What is missing

- **Demos** are compared only where random play waited long enough on the title
  for one to start.
- Mission files of the versions 1.0 to 1.2 are read; only those shipped with
  the games were compared.
- The wide picture and smooth motion have no test of their own; they do not
  touch the rules, and what is compared is the narrow picture without
  smoothing.
- Real things: a real Windows, two real computers, a real game pad.
- The films of the games themselves, see "Films".
- Nobody has listened to the music next to that of an original sound card.

## Things found on the way

- `js_port/src/games/sb2/decor.js:349` uses `speed` without importing it (not
  fixed there; this port only reads the others).
- ENet's throttle in the SDL3 port and `cna_port`, see "Several players":
  on a restless link other players may stand still. One line in
  `port/common/net/session.cpp` would switch it off (not done there).
- The hashes in `port/third_party/tinysoundfont/README.md` do not match
  its files.
- `/rv/cnaccache` is a folder of its own, not a link to `~/.cache/ccache` as
  the build rules of the machine say; its limit was the default 5 GiB until
  the owner had it set to 50 GB on 2026-12-25.
