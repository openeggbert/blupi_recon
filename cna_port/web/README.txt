Speedy Blupi and Speedy Eggbert - CNA port for the web, version @VERSION@
========================================================================

The CNA port of the reconstructed games (the SDL3 port's game code on the
CNA framework), compiled to WebAssembly: Speedy Blupi 1 / Speedy Eggbert 1,
Speedy Blupi 2 / Speedy Eggbert 2, the Speedy Eggbert Demo, Speedy Eggbert
SE Valueware and the June 1998 Speedy Blupi Demo.

The original games' files are NOT included: you need your own copy of the
game. On the first start the page asks for its folder (the one that contains
DATA, the image folders and SOUND). The game's files are copied into this
browser's storage (IndexedDB) and stay there; nothing is uploaded. Saved
games and settings are kept there too.


Starting
--------

Browsers do not run this from a file:// page. Serve the folder:

  python3 serve.py

and open http://localhost:8080/ in Chrome, Firefox or Edge. Any other static
web server works too (it must send .wasm as application/wasm).

Choose a game, then "Choose the game folder...", then "Play". The next time
"Play" starts at once. "Remove the stored game files" frees the space again.

Renderer: WebGL 2 by default. Add &renderer=WEBGPU to the address (after
?program=...) for CNA's WebGPU renderer, in a browser with WebGPU.

Keys, mouse and gamepads work as in the desktop version; Alt+Enter switches
to full screen. Sound starts after the first click or key (browsers keep a
page silent until then). The intro and ending movies are not played, as in
the desktop version.

This folder: index.html, loader.js and style.css (the page), one folder per
program (its .js and .wasm), soundfont/ (the music's SoundFont, GeneralUser
GS), serve.py, and the licences: COPYING.txt (the port, GPL v3),
THIRD_PARTY.txt, LICENSE-CNA.txt, LICENSE-SDL3.txt and
soundfont/LICENSE-GeneralUser-GS.txt.
