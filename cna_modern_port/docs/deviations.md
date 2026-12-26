# Where the new game differs from the original

The aim is the same behaviour, to the tick. These are the places where it is
knowingly not so. Everything else that differs is a mistake.

## Mistakes of the original that are not repeated

1. **The two crate palettes of the editor.** The original keeps one counter for
   both palettes and reads beyond the end of a table with it. Here every
   palette has its own, and an index out of range starts again at the first.
2. **A bomb for the player put on top of something else.** With the tool for
   personal bombs, clicking where another object stands at exactly the same
   place made "that object's kind plus one". Here the object keeps its kind.
3. **Transformations and vehicles.** Blupi's way of moving is one of several
   (on foot, helicopter, balloon, ...) and his power one of several (shield,
   lollipop, ...), never two at once. The cheats could set two flags at once in
   the original; here the vehicle cheat ends a balloon or a crushing, and the
   shield cheat replaces a drink or a lollipop.
4. **The last one standing.** When the other players have left a common
   mission, the sound comes from where Blupi is.
5. **Doors.** Missions for several players (200 and up) have no doors to open
   in the list of 200; the original wrote beyond it.
6. **The size of a world on the screen for backgrounds.** For a world that is
   high and narrow the original lit the button of the wide and low one.
7. **Enter in the name of an exported mission** no longer deletes the selected
   text: control characters are not letters.
8. **A mission exported with ".xch" in the middle of its name** can be read back.
   The original looked for a file with ".xch" added once more.
9. **Escape in the list of saved games** (first game), opened from the page of
   players, leads back to them. The original led to the pause of a game that was
   not there.
10. **After 27 minutes in one mission** of the first game the counters of its
    animations ran over and things showed wrong pictures. They start again here,
    as in the second game.

## What is left out or done otherwise

11. **No "insert the disc".** The screens that waited for the CD and tested it
   do not exist. A mission that cannot be read leads back to the title (in the
   demo of June 1998 to its closing page, as there).
12. **Official missions changed with the cheat** are written to the player's
   folder and read from there first; the installed game is never written.
13. **Films** (`movie/play001.avi`, `movie/win301.avi` ..., each with its sound
    in a `.blp` file beside it) are decoded by the program itself: Microsoft
    Video 1, Cinepak, RLE and uncompressed pictures. The original left that to
    Windows and whatever was installed there. A film in another format is
    skipped like a missing one. While a film is shown, only Escape, Enter and
    Space do something: they end it. The pictures are enlarged smoothly.
14. **Music** is played by a synthesizer of the program with a SoundFont; the
    original gave the notes to the sound card. Music turned to volume 0 stops
    at once.
15. **The mouse pointer** is that of the system (arrow and hand), not the
    drawn one of the game.
16. **Game pads** take the place of the joystick: the stick or the cross, and
    the buttons A, B, X, Y as buttons 1 to 4.

17. **Games of several players** find each other the way the SDL and CNA ports
    of the original do: by UDP on the local network or at an address given when
    the program starts, or in a room of a Free Direct server on the Internet;
    not through DirectPlay. The messages of the lobby and of play are those of
    the original.
18. **Colours.** The first game had no setting for true colour and took it from
    `config.def`; here true-colour pictures are used wherever they are installed.
19. **The saved games of the two games** are kept apart (`first-game/` in the
    user folder): their files have the same names but not the same contents.
    The demos and the value edition have folders of their own as well.
20. **Players that came with the game.** The Speedy Eggbert Demo was delivered
    with a player of its makers (`INFO001.BLP`), because it kept players in its
    own folder. Here players are kept elsewhere, and everybody starts new.

## Additions that do not change the game

- A wide picture (`--wide`, F10): more of the world at both sides. What happens
  in the world does not depend on it.
- Smooth motion (`--smooth`, F9): pictures between two ticks. The ticks are the
  same.
- True-colour pictures follow the two settings of the original, not the speed
  test it ran at the start.

## Mistakes of the original that are kept

Because players know them or missions rely on them:

- Speedy Eggbert 2 begins with two pictures of its publisher, three seconds
  each. Where the installed copy lacks them (`INTRO1`, `INTRO2`), the screen is
  black for that time; any key goes on.
- From the screen after a lost mission, Escape leads to the page of missions
  of one's own, also in the story.
- The small picture of a mission is drawn by letting the world play one
  picture; lightning and dripping in it are those of that moment.
- In the demo of June 1998 a shaking picture may lead a few pixels beside the
  map; the background is cut there.
- A world that is created anew keeps two unused numbers of the first two
  objects of the world before it; they are saved with it.
