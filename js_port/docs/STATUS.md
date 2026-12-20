# JavaScript port: status

Evidence labels as in the repository: [EVIDENCE] observed by a command whose result is recorded
here, [HYPOTHESIS] believed but not verified, [OPEN] not done or not known.

## Work log (newest last)

- 2026-12-20: architecture (README.md); core helpers (`src/core`: C semantics, byte-exact structs,
  MS rand, FNV-1a 64, fixed tick); software renderer and BMP decoder (`src/render`); VFS, language
  packs, posted-message queue (`src/platform`); constant/table extraction
  (`tools/extract_constants.py`, SB1: 1434 constants, 112 tables) and import maintenance
  (`tools/fix_imports.mjs`).
- SB1 hand-written modules so far: jauge, button, menu, text, misc, pixmap, sound, globals,
  event (event.js, event_io.js, event_input.js).
- SB1 complete: CDecor (decor, decblock, decblupi, decmove, decdesign, decnet), CMovie/CNetwork,
  the main program (blupi.js), state hash, headless runner (`tools/headless.mjs`), golden
  comparison (`tools/golden.mjs`), the port's test probes (`probe.js`, `--probe`).
- SB1 edition programs (`src/games/sb1/editions/`): Eggbert Demo, Valueware (overlays of
  `games/sb1-eggbert-demo`, `games/sb1-eggbert-value`) and the June 1998 demo (its own tree
  `games/sb1-blupi-demo/src`: phase table without `bLocked`, other Blupi animation and mirror
  tables, extracted to `editions/june_generated/`; other code differences as overrides).
- SB2 (`src/games/sb2/`): hand-ported from games/sb2/src (both editions share it, as in the SDL3
  port; the Blupi overlay games/sb2/blupi differs only in code generation) and the port's SB2
  adapters (port/games/sb2/game: event.cpp derivative with both phase tables, pixmap with
  BackgroundCache/CacheAll and two colour settings, sound with music by number and CD-audio
  stand-ins, main, state hash). Derived from the SB1 modules function by function
  (`tools/func_diff.py` lists the changed C++ functions; `tools/replace_js.py` swaps them).
- Multiplayer (`src/net/`): the SDL3 port's session layer (session.js), Free Direct relay client
  over the browser's WebSocket with WebRTC datagrams (relay.js), the game-protocol validator
  (game_protocol.js) and the CNetwork adapter (relay_backend.js); the server/room screen is an HTML
  dialog. free-direct-server built out of tree for the tests (`build/free-direct-server`, the
  Free Direct checkout unchanged, ccache, 8 jobs).
- Browser: page (`index.html`, `style.css`, `src/main.js`), IndexedDB storage, folder import
  (directory input, File System Access, drop), target chooser, Canvas 2D presenter (nearest
  neighbour, fit or integer scaling, fullscreen), keyboard/pointer/touch/gamepad input, Web Audio
  effects mixer, SoundFont synthesizer in an AudioWorklet, local server (`tools/serve.mjs`), headless
  Chrome check (`tools/browser_check.mjs`).

- Widescreen (`src/render/wide.js`, `src/app/wide_editor.js`): the SDL3 port's ROADMAP stage 8
  without interpolation. Build has a view mode (no state changes, loops over the view's width,
  floor division left of the world, parallax anchored to the centred frame, screen layer at
  `hudX`); SetDecor draws the wide world first, then the frame's own Build, records DrawButtons'
  blits and lays them over the view, then the cursor (side areas: the host's mouse). Menus show
  the frame centred. The editor's toolbar sits at the left edge; its mouse and arrow keys are routed
  as the port's PortEditorMouse/PortEditorScrollBlocked. Automatic width as the port's
  update_auto_width (4:3 .. 21:9, 1120 at most, even).
- Serving: `js_port/port/` and `js_port/soundfont/` are symbolic links to the SDL3 port's language
  packs and the GeneralUser GS submodule, so any static server that follows links serves the page
  (a user's `python3` server on js_port/ returned 404 for the packs before);
  `tools/build_site.mjs` builds a self-contained copy in `build/js-port/site/`.

## Decisions

- Game logic is ported by hand (user decision 2026-12-20). Only constants and static data tables
  are extracted by script, from Clang's AST of the unchanged sources in the SDL3 port's compile
  context.
- `_EGAMES` arms of the shared source (error paths after a failed background or mission load,
  `CheckWorld1`, quitting from WM_PHASE_BYE) are a run-time flag set from the recognised edition,
  as the reconstruction's own `#if _EGAMES` arms say. The SDL3 port compiles them at their Blupi
  value and maps only the quit; the only other differences are error paths with missing data.
- `_DEMO`/`_VALUE` arms are the full game's in the base classes; the edition programs override the
  functions their overlays change (planned: `src/games/sb1/editions/`).
- Saved structures the original wrote from uninitialised stack memory (DescInfo's reserved fields)
  are written as zeros.

## Verification

Golden traces: `node js_port/tools/golden.mjs <scenario>` runs `tools/headless.mjs` on this
machine's test data (`build/cna-data/<edition>/`) and compares every checkpoint (frame, phase, state
hash, screen hash) with the SDL3 port's `port/tests/golden/<scenario>.trace`.

- [EVIDENCE, 2026-12-20] SB1 Speedy Blupi US (`sb1/blupi/us` data): `attract8` and `attract16`
  (7500 frames each, the seven attract demos, 8 bpp palettized and RGB565), `tour8`, `tour16`,
  `tour16_de` (every menu screen, German pack), `editor8`, `editor16`: PASS, every checkpoint equal
  (state and screen hashes).
- [EVIDENCE, 2026-12-20] SB1 Speedy Eggbert EN (`sb1/eggbert/en` data): `eggbert_attract16` PASS.
- [EVIDENCE, 2026-12-20] `effects8`, `effects16` (test probes: shield, power, cloud, hide, front,
  notifications, network Blupis): PASS.
- [EVIDENCE, 2026-12-20] Edition programs: `eggbert-demo_attract8`, `eggbert-value_attract16`,
  `eggbert-value_attract8`, `blupi-demo_attract8` (June 1998 demo): PASS, 750 checkpoints each.
- [OPEN] `options16`: the SDL3 port's own Display options screen; the JS port has HTML settings
  instead, so this scenario does not apply.

- [EVIDENCE, 2026-12-20] SB2: `sb2_eggbert_attract16/8`, `sb2_blupi_attract16/8` (8000 frames, all
  ten demos 300..309), `sb2_eggbert_tour16/8`, `sb2_blupi_tour16/8`, `sb2_eggbert_editor16/8`,
  `sb2_blupi_editor16/8`: PASS, every checkpoint (`node js_port/tools/golden.mjs sb2_...`).
- [EVIDENCE, 2026-12-20] SB1 regression after the SB2 work: every SB1 scenario above PASS again.

Browser (`node --experimental-websocket js_port/tools/browser_check.mjs ...`, Chrome 14x headless):
- [EVIDENCE, 2026-12-20] `golden tour8` inside the page: PASS (160 checkpoints, 1.1 s): the same
  code gives the same hashes on Chrome's engine.
- [EVIDENCE, 2026-12-20] `play sb1/blupi/us`, `play sb1/eggbert/en`: the page imports the test data
  folder into IndexedDB, starts it (title screen drawn, frames advance: 40 -> 543 in 25 s), reloads
  and starts it again from IndexedDB; the SoundFont loads in the AudioWorklet (`ready`); no page
  errors. Screenshots in `build/js-port/browser/`.
- [EVIDENCE, 2026-12-20] Per-target cross-check with the SDL3 port (`node js_port/tools/compare_port.mjs`;
  runs build/port-linux's programs, never an original executable): all 16 targets PASS for 3000 frames
  of attract mode (300 checkpoints each), all 12 SB1 targets PASS the menu tour (tour.input, 8 bpp,
  160 checkpoints) and the 4 SB2 targets PASS the SB2 tour (sb2_tour.input, 16 bpp).
- [EVIDENCE, 2026-12-20] Multiplayer between the JS page (headless Chrome) and the SDL3 port's native
  Linux programs through a local free-direct-server 1.x with WebRTC (`browser_check.mjs relay|relayclient`):
  `relay sb1/blupi/us` (page hosts, native joins; both reach PLAY; page datagrams 405 sent / 396
  received over WebRTC), `relay sb2/eggbert/en` (407/424), `relayclient sb1/blupi/us` (native hosts,
  page joins and gets START; 389/363), `relayclient sb2/blupi/en` (357/363): PASS.
  Found and fixed while testing: the host's session epoch was a negative JS number, so members'
  envelopes (unsigned) never matched it.
- [EVIDENCE, 2026-12-20] Multiplayer with the CNA port's native Linux programs (`browser_check.mjs
  --native cna`, build/cna-linux): `relay sb1/blupi/us` (page hosts, blupi-cna joins, both reach
  PLAY; WebRTC 402/391) and `relayclient sb2/blupi/en` (blupi2-cna hosts, the page joins and gets
  START; 387/363): PASS. Re-run after the widescreen work with the SDL3 programs: `relay
  sb2/eggbert/en` (408/423), `relayclient sb1/blupi/us` (390/363): PASS.
- [EVIDENCE, 2026-12-20] Firefox 140.15 ESR headless (`node --experimental-websocket
  js_port/tools/firefox_check.mjs golden tour8 play sb1/blupi/us play sb2/eggbert/en`, WebDriver
  BiDi): the in-page golden `tour8` PASS (160 checkpoints: the same hashes on SpiderMonkey as on V8
  and in the SDL3 port); `play` of both targets PASS (import, 160 frames in 8 s, SoundFont ready in
  the AudioWorklet, AudioContext running, started again from IndexedDB, no page errors).
- [EVIDENCE, 2026-12-20] `wss://`: `browser_check.mjs --wss relay sb1/blupi/us`: free-direct-server
  with a certificate made for 127.0.0.1 (`build/js-port/tls`, `--tls-cert/--tls-key`), the page
  in Chrome (told to accept the certificate) and the native SDL3 client (trusting it through
  SSL_CERT_FILE) both on `wss://127.0.0.1`; both reach PLAY, WebRTC 405/399: PASS. The public
  server `fds.openeggbert.com` and a certificate from a public CA have not been tried.
- [EVIDENCE, 2026-12-20] SB2 CD audio: a copy of the sb2/blupi/en test data with `CDAudio=1` in
  DATA/Config.def and synthetic 4 s sine tracks `music/track01..20.wav` (`build/js-port/cd-test`,
  nothing original changed); `browser_check.mjs --data-root build/js-port/cd-test cdaudio
  sb2/blupi/en`: the editor's test play (music 1; the hub, mission 1, has no music) makes
  CSound::PlayMusic take CD track 1, the page decodes it (4.0 s) and plays it, AudioContext
  running: PASS. Real ripped CD tracks have not been tried.
- [EVIDENCE, 2026-12-20] Disconnect notice: `relay sb1/blupi/us` now stops the server after the
  game; within 2.5 s the page shows "Disconnected from the Free Direct server ..." (screenshot
  `build/js-port/browser/relay-sb1-blupi-us-disconnected.png`): PASS. The "tab was hidden" and
  "connected again" notices are not exercised (headless Chrome cannot hide a tab, see below).
- [EVIDENCE, 2026-12-20] Multiplayer fallback: with `free-direct-server --no-webrtc`
  (`browser_check.mjs --no-webrtc relay sb1/blupi/us`) the page sends everything over the WebSocket
  (no data channel) and the session reaches PLAY on both sides: PASS.
- [EVIDENCE, 2026-12-20] Widescreen against the SDL3 port (`compare_port.mjs --wide W --shots ...`:
  the port's `--wide W --screenshot`, which writes the wide view, and the JS headless runner's):
  all 16 targets, 3000 frames of attract mode at 1120 wide, 5 screenshots each (menus and demo
  play): traces equal and every screenshot pixel-identical; the editor scripts
  (`editor.input` on sb1/blupi/us and sb1/eggbert/en at 1120, 4 shots; `sb2_editor.input` on
  sb2/blupi/en and sb2/eggbert/en at 854 and 1120, BUILD phase with the toolbar at the left edge):
  pixel-identical.
- [EVIDENCE, 2026-12-20] A wide view changes nothing in the simulation or the 640x480 frame:
  `golden.mjs --wide 1120` on 13 scenarios (SB1 attract 8/16, tour8, editor16, effects 8/16,
  Eggbert, June demo; SB2 attract, tour, editor): PASS, every state and screen hash.
- [EVIDENCE, 2026-12-20] Wide view in the page (`browser_check.mjs wide sb1/blupi/us wide
  sb2/eggbert/en`, `?test-view=1120` and the golden editor script): canvas 1120x480, the editor's
  toolbar at the left edge, the world drawn beyond the frame (88-92 % of the right 400 columns
  lit): PASS. Screenshots `build/js-port/browser/wide-*.png`.
- [EVIDENCE, 2026-12-20] Unit tests `node --test js_port/tests/`: 33 tests, 33 pass (rand, FNV,
  structure sizes, BMP; wide placement and parallax; relay addresses, room IDs, invitations,
  session envelope; identification of all 16 test-data folders, and of SB2 folders without
  executables; determinism: two runs and a wide run equal the golden trace for 1500 frames of SB1
  and SB2 attract mode).
- [EVIDENCE, 2026-12-20] Full golden regression after the widescreen work (`golden.mjs`, all
  scenarios): 29 PASS; `options16` is the SDL3 port's own options screen, reported as not
  applicable.
- [EVIDENCE, 2026-12-20] Serving: `browser_check.mjs --site . --page /js_port/ play sb1/blupi/us`
  (the repository served as plain files) and `--site build/js-port/site play sb2/eggbert/en`
  (`build_site.mjs --soundfont`): PASS, language pack and SoundFont loaded.
- Headless Chrome reports the page unfocused; the game then pauses (WM_ACTIVATEAPP 0, as the original
  and the SDL3 port do), so the check enables DevTools focus emulation.

Findings while comparing:
- The SDL3 port's trace hashes, screen hash and multiplayer content fingerprint use the FNV basis
  1469598103934665603 (the standard basis without its last digit); the language catalogue uses the
  standard basis. `src/core/fnv.js` has both.
- Clang's JSON AST writes array fillers as `"array_filler": [filler, element0, ...]`; the
  extractor handles it (the phase table's buttons were lost before).
- The provider list is the SDL3 port's desktop list in headless runs (three entries), so the
  service screen draws like the golden traces; the browser lists the Free Direct server only.

SB2 demo (read-only research, nothing downloaded, registered or run):
- [EVIDENCE, 2026-12-20] The local materials hold no SB2 or Speedy Eggbert 2 demo edition: the
  inventory of `/rv/tmp/speedy-blupi-games/all-files.csv` lists only the full Speedy Blupi II and
  Speedy Eggbert 2 installs (their DATA/DEMO3xx.BLP files are the attract-mode recordings, not a
  demo edition); WARC 200 (the Drive archive) has the two SB1 demos only; the openeggbert.com games
  list (`src/Blupi/Games/index.md`) names "Speedy Blupi Demo" and "Speedy Eggbert Demo" only.
- [OPEN] Whether a public SB2 demo ever existed is not established; it is not a registered target
  and the JS port has no SB2 demo support.

## Limitations and open points

- [OPEN] Browsers: Chrome and Firefox (headless, this machine) have run the page. Safari, mobile
  browsers, real touch screens and real gamepads have not been exercised; the touch controls and
  the Gamepad API mapping follow the SDL3 port's but are untested on devices.
- [EVIDENCE, 2026-12-20] The page's own handling of a hidden tab, simulated
  (`browser_check.mjs --hide 8 relay sb1/blupi/us`: in play, `document.hidden` and
  `visibilitychange` are overridden in the page for 8 s): the game paused (WM_ACTIVATEAPP 0,
  `m_time` stayed at 3), the connection held, on return the notice "The tab was hidden for 9 s:
  the game was paused; the connection to the server held." appeared and play went on; the native
  client finished its game: PASS.
- [OPEN] A real browser hiding, throttling or freezing the tab in a multiplayer game. Tried (`browser_check.mjs --freeze 10
  relay sb1/blupi/us`): another tab activated in front and `Page.setWebLifecycleState frozen`, but
  headless Chrome keeps the page `visible` and running (200 frames in the 10 s), so neither the
  visibility handling nor a real freeze could be produced here; the session simply continued.
  A windowed Chrome under `xvfb-run` (`--headful`) did not get through a run on this machine (it
  hung until the time limit), so this stays untested.
  The page's handling (pause on `visibilitychange`, the notices) is therefore untested in a real
  background tab.
- Public server `fds.openeggbert.com` (tried with the owner's consent, 2026-12-20):
  - [EVIDENCE] It refuses this page when served from `http://127.0.0.1` ("this web page may not
    use the server", the server's error 7): it admits web pages from `https://openeggbert.github.io`
    only (`--allow-origin`, `port/docs/FREE_DIRECT_SERVER.md`); native programs send no Origin.
    The page can use it once hosted there (or the server allows another origin); changing the
    server is out of scope.
  - [EVIDENCE] The JS port's own relay client and session layer (`src/net/relay.js`,
    `session.js`, run in Node, which sends no Origin; `node --experimental-websocket js_port/tools/relay_probe.mjs wss://fds.openeggbert.com/`)
    over `wss://fds.openeggbert.com/`: room created, session hosted, listed and joined (2
    members), a reliable message each way: PASS.
  - [OPEN] A browser page from an allowed origin against the public server, and a game played on
    it, have not been run. The SDL3 and CNA programs
  have been tried against the page (above).
- Free API clients cannot share a room with the page, by design of the existing clients, not of
  the JS port: [EVIDENCE] the Free API builds speak Free Direct's DirectPlay layer over the relay
  with the compatibility identity `blupi_recon/<game>-<edition>/<rc name>/1`
  (`freeapi/README.md`, "Internet multiplayer"), while the SDL3 and CNA ports speak the session
  envelope of `port/common/net` with `blupi-sdl3/<game>/<edition>/<protocol>.<version>/<content>`,
  and the server admits only the identity that created a room (`port/docs/MULTIPLAYER.md`). The
  page follows the SDL3/CNA protocol, so it plays with those programs. Playing with Free API
  clients would need a second, DirectPlay-level implementation in the page (not done) and still
  could not mix both kinds in one room without changing the server, which is out of scope.
- [OPEN] The SDL3 port's frame interpolation (`--interpolate`) is not ported: the wide view and the
  frame show the last tick, as the original does.
- Movies: like the SDL3 port, the AVI intro/win movies are not played; the game continues as when
  they are missing.
- CD music (SB2, `CDAudio=1`): played from `music/trackNN.wav|ogg|flac` in the player's folder
  (the SDL3 port's stand-ins); verified with synthetic WAV tracks (above), not with real rips.
- No SB2 demo edition exists among the targets or the local materials (above).
- The SDL3 port's own Display options screen (`options16`) is replaced by the page's HTML settings.
- No original game data or media is packaged: players import their own folder; the GeneralUser GS
  SoundFont is linked from the repository's submodule (its own licence), never copied into js_port/.

