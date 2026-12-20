// Speedy Blupi 2 / Speedy Eggbert 2: the language service's data (port/games/sb2/game/language_catalog.h).

export const catalog = {
    game: 'sb2',
    defaultVariant: 'en',
    blupiEnglish: 'en',
    germanLayout: false,   // SB2 German changes resources only
    // The executables (FNV-1a 64 of the whole file, size), read statically.
    builds: [
        { hash: 'b6a77f6d19a2108a', size: 602624, edition: 'eggbert', code: 'en' },
        { hash: '3415a27364573f80', size: 587264, edition: 'blupi', code: 'en' },
        { hash: 'a7b2d94bfbf344f2', size: 589824, edition: 'blupi', code: 'de' },
        { hash: 'bea90abfcff97a9f', size: 589312, edition: 'blupi', code: 'fr' },
    ],
    // The editions, told apart by IMAGE08\INIT.BLP; the version their title screen shows and the
    // credit line Eggbert 2 adds (games/sb2/src/event.cpp, DrawButtons' _EGAMES block).
    titles: [
        { hash: '303f9019259f1aba', edition: 'blupi', version: 'Version 2.2', credit: '' },
        { hash: '8fb3f4b9330a6370', edition: 'eggbert', version: 'Version 1.0', credit: 'by www.epsitec.com' },
    ],
    // The built-in packs (port/games/sb2/languages/), by edition.
    packs: {
        blupi: ['blupi-en.txt', 'blupi-de.txt', 'blupi-fr.txt'],
        eggbert: ['eggbert-en.txt'],
    },
    packDir: 'games/sb2/languages/',
};
