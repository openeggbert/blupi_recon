# Notice

## This program

The modern CNA port (`cna_modern_port/`, the program calls itself
blupi-modern) is a rewrite of Speedy Blupi / Speedy Eggbert and of Speedy
Blupi 2 / Speedy Eggbert 2. It was written by reading the reconstructed source
of the original game in this repository (`src/`, `games/`; GPLv3) and is a
derived work of it. It is distributed as the rest of the repository is, under
the GNU General Public License, version 3 (GPLv3); see `LICENSE` in the root.

## The original game

Speedy Blupi, Speedy Eggbert and their second parts are © Epsitec SA (Daniel Roux). Their
pictures, sounds, music, missions and films are not part of this repository
and must not be added to it. The program reads them from an installed copy of
the game.

The words of the games in `data/sb1/texts` and `data/sb2/texts` come from the string tables of the
original programs, as the reconstructed resources carry them. The numbers in the other files
of `data` (animations, tiles, positions of buttons) come from the tables
of the original programs as well.

## What it is built with

| What | Where | Licence |
|---|---|---|
| CNA, with sharp-runtime, easy-gl, meta-gl and SDL3 | linked by the program in `app/`, not contained here | Ms-PL (CNA), see CNA's own notices for the rest |
| TinySoundFont, TinyMidiLoader | `port/third_party/tinysoundfont` of this repository | MIT, zlib |
| nlohmann/json | found on the machine, for reading `data/` | MIT |
| ENet | found on the machine, for games of several players | MIT |
| Mbed TLS | found on the machine, for servers with `wss://` | Apache-2.0 or GPL-2.0-or-later |

**Open question before programs are passed on:** the GPLv3 of this code and the
Ms-PL of CNA have conditions that do not obviously fit together in one
program. Nothing has been decided about it; until then only the source is
meant to be distributed, not built programs. (The editor of the Blupi games,
eggbert-editor, solved the same question with an exception of its own; that
exception belongs to that project and does not carry over to this one.)

The instruments for the music are GeneralUser GS, the submodule
`port/third_party/generaluser-gs`, if it is checked out. It is not part of the
program, which reads it where it is.
