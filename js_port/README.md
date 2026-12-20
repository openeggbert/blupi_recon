# Speedy Blupi and Speedy Eggbert — native JavaScript web port

A browser port of the reconstructed games (all 16 targets of `../targets.json`), written by hand in
vanilla JavaScript ES modules. No C++, no WebAssembly, no game engine, no bundler and no runtime
dependency: the page is ordinary static files served over `http://localhost` or HTTPS.

It is additive: it reads the historical reconstruction (`../src`, `../games/*/src` and their
overlays) and the SDL3 port (`../port`) as references and never changes them. Players import their
own game folder; no original data is packaged. Status, evidence and open points:
[docs/STATUS.md](docs/STATUS.md).

## Architecture

```
index.html, style.css      page chrome: import, target chooser, settings, touch controls, status
src/main.js                browser bootstrap: storage -> identification -> game -> loop
src/core/                  platform-neutral helpers (C integer/string semantics, structs with
                           exact C layouts, MS C rand, FNV-1a 64, fixed-tick timing)
src/render/                software renderer: 8 bpp palettized and RGB565 surfaces with the
                           DirectDraw blit rules of the SDL3 port; BMP decoder; canvas presenter;
                           the wide view (wide.js: view placement, parallax, UI replay, cursor)
src/platform/              file system (data root read-only + user root), IndexedDB storage,
                           target identification, language packs, input mapping, Web Audio mixer,
                           MIDI (SMF parser, SoundFont 2 parser, synthesizer in an AudioWorklet),
                           canvas presentation (nearest-neighbour, integer scaling, wide view)
src/app/                   session factory, headless runner, host events -> window messages,
                           the wide editor's input routing (wide_editor.js)
src/net/                   Free Direct relay client (WebSocket + WebRTC DataChannel), the session
                           envelope and the game-protocol validator of port/common/net, and the
                           CNetwork adapter (relay_backend.js)
src/games/sb1/             Speedy Blupi 1 / Speedy Eggbert 1: one module per historical TU
                           (event, decor, decblupi, decblock, decmove, decdesign, decnet, button,
                           jauge, menu, text) plus the platform classes the SDL3 port replaces
                           (pixmap, sound, movie, network, misc, blupi = the main program)
src/games/sb1/editions/    the Eggbert Demo, Eggbert Valueware and June 1998 Blupi demo: subclasses
                           overriding exactly the functions their overlays change
src/games/sb2/             Speedy Blupi 2 / Speedy Eggbert 2, a separate game with its own modules
tests/                     node --test suites (no npm packages); tests/browser: golden traces
                           inside the page
port/, soundfont/          symbolic links to the SDL3 port's language packs and GeneralUser GS
tools/                     serve.mjs (static server), build_site.mjs (self-contained copy),
                           headless.mjs (trace runner), golden.mjs (golden traces),
                           compare_port.mjs (the same run in the SDL3 port and here, traces and
                           screenshots), browser_check.mjs (headless Chrome over the DevTools
                           protocol: golden, play, relay, relayclient, wide),
                           firefox_check.mjs (the same in Firefox over WebDriver BiDi),
                           extract_constants.py (def.h/resource.h/tables -> JS data), and the
                           porting aids func_diff.py, replace_js.py, fix_imports.mjs,
                           undefined_calls.mjs
```

Rules the code follows:

- **The game core is platform-neutral.** `src/core`, `src/render`, `src/games` and `src/net/protocol`
  run unchanged in Node (tests, traces) and in the browser. Browser APIs live in `src/platform`,
  `src/net` transports and `src/main.js`.
- **Hand-written logic, faithful to the reconstruction.** Each game module mirrors one historical TU,
  function by function, in the same order and with the same names, so it can be diffed against the
  C++ by eye. C semantics are explicit: integer division truncates (`(a / b) | 0`), `short`/`char`
  storage wraps (structs with typed fields), struct assignment copies. Only constants and static data
  tables (`def.h`, `resource.h`, `dectables.cpp`, `pixtables.h`, `texttables.h`) are extracted by a
  script, from the preprocessor's final values.
- **Simulation and presentation are separate.** The game advances in fixed 50 ms ticks (the
  original `Timer=50`) from a monotonic accumulator; `requestAnimationFrame` only presents the latest
  tick. Each tick runs the historical `UpdateFrame`, `SetDecor` (`Build` or the background, then
  `DrawButtons`) and `Display` into a 640x480 software frame (8 bpp with palette or RGB565, as the
  game's `TrueColor` setting chooses), which is converted to RGBA and drawn with nearest-neighbour
  scaling on one Canvas 2D surface. DOM nodes never draw sprites.
- **Wide view** draws more of the world around the faithful frame into a wider software target, as
  the SDL3 port's optional widescreen does (play: the world centred on the frame and clamped at the
  world's edges, the HUD in the centred frame; editor: the toolbar at the left edge; menus: the
  frame centred). `Build` has a view mode that changes no game state; the 640x480 frame is drawn
  as before and is never stretched or cropped, and the simulation never sees the view width.
- **Data and saves.** The player's folder is copied into IndexedDB (only the folders the game
  reads). Writes (saves, player info, user missions, settings) go to a separate user store; a user
  file shadows the data file of the same name, as in the SDL3 port.
- **Identification** reads only files: the executable's SHA-256 against `targets.json` (and the
  language catalogue of the SDL3 port), the title image and folder markers. No executable is run.

## Multiplayer

The game's "Internet through a Free Direct server" provider opens an HTML dialog for the server
(`fds.openeggbert.com` by default, or `ws://host:port`, `wss://...`) and the room: an empty room
creates one and shows its ID and a link (`?server=...&room=...`) for the other players. The page
speaks the Free Direct relay protocol as the SDL3 port's native client does (the same Hello,
compatibility string `blupi-sdl3/<game>/<edition>/<protocol>.<version>/<content>`, session
envelope, lobby relaying and fan-out), so browser and desktop players share rooms and sessions.

- Transport: the WebSocket carries everything reliable. When the server offers WebRTC (Welcome flag
  bit 2) the page opens one unordered, unreliable data channel for the game's unreliable messages
  (no STUN/TURN: the server is the peer). Without it, or while it is not open, those messages go
  over the WebSocket: the documented fallback, nothing else changes. Browsers have no raw UDP, so
  the server's UDP datagrams are never used from a page.
- A page must use `wss://` when it is itself served over HTTPS (browsers block `ws://` there); the
  dialog defaults to the secure scheme on HTTPS pages.
- Background tabs: browsers throttle or freeze timers in hidden tabs. The page treats hiding like
  the original treats losing focus (WM_ACTIVATEAPP 0: the game pauses, held keys are released,
  audio is suspended) and resumes without a catch-up burst. The WebSocket stays open (the server's
  pings are answered by the browser itself), but a hidden player's game sends nothing while it is
  paused, exactly as a native player whose window lost focus; keep the game tab visible in a
  multiplayer game. A closed or reloaded tab leaves the session like a disconnected player.
  The page shows a notice over the game when the tab comes back after being hidden, when the
  connection to the server is lost (the game's session has then ended, as for a native player whose
  connection broke; there is no resuming a game in progress) and when it is connected again; the
  server screen then offers the same server and room.

## Implementation sequence

1. Core: C helpers, structs, rand, hash, surfaces, BMP, VFS, identification, language packs.
2. Vertical slice (sb1/blupi/us): CPixmap, CText, CButton, CJauge, CMenu, CEvent, CDecor and the
   main program; title, menus, gameplay, input, settings; headless traces against the SDL3 port's
   golden traces (`port/tests/golden`).
3. SB1 complete: editor, save/load, every language and edition, the demo/Valueware/June 1998 demo
   variants.
4. SB2 (Speedy Blupi 2 EN/DE/FR, Speedy Eggbert 2).
5. Sound effects (Web Audio) and MIDI music (SoundFont synthesizer in an AudioWorklet).
6. Wide view, integer scaling, fullscreen, touch and gamepad.
7. Multiplayer through a Free Direct server, interoperating with the SDL3 port.

## Running

```bash
node js_port/tools/serve.mjs            # http://127.0.0.1:8642/ (--port N, --host H)
node --test js_port/tests/              # unit tests
node js_port/tools/headless.mjs --data build/cna-data/sb1-blupi-us --frames 7500 --trace out.trace
```

The page needs, besides its own files, the SDL3 port's language packs (`port/languages/`,
`port/games/sb2/languages/`) and, for MIDI music, a SoundFont. `js_port/port/` and
`js_port/soundfont/` hold symbolic links to them in the repository (nothing is copied), so any
static server that follows links can serve `js_port/` as it is, e.g.
`cd js_port && python3 -m http.server 8642`. `tools/serve.mjs` mounts the same files itself. A
server that refuses links can serve the whole repository (open `/js_port/`; the page then looks
one level up) or a self-contained copy:

```bash
node js_port/tools/build_site.mjs [--soundfont]   # build/js-port/site/ (ignored by git)
node js_port/tools/serve.mjs --site build/js-port/site
```

Without a SoundFont on the server the player can choose a `.sf2` file in the settings.

Licences: the synthesizer (SoundFont 2 and Standard MIDI File parsers, voices, AudioWorklet) is
this port's own code; no third-party JavaScript is used. GeneralUser GS v2.0.3 is S. Christian
Collins's SoundFont under the GeneralUser GS License v2.0
(`port/third_party/generaluser-gs/documentation/LICENSE.txt`: free use including in software
projects); `js_port/soundfont/` only links to the repository's submodule, and
`build_site.mjs --soundfont` copies it with its licence and readme next to it. No original game
data or media is part of the page: players import their own installed folder.

See [docs/STATUS.md](docs/STATUS.md) for what has been verified, how, and what has not.
