// Speedy Blupi 1 / Speedy Eggbert 1: the language service's data (port/games/sb1/game/language_catalog.h).

export const catalog = {
    game: 'sb1',
    defaultVariant: 'us',
    blupiEnglish: 'us',
    germanLayout: true,
    // The executables of the editions and languages (FNV-1a 64 of the whole file, size).
    builds: [
        { hash: 'd640855283598e8a', size: 535552, edition: 'blupi', code: 'us' },
        { hash: '610b8c906f647304', size: 538112, edition: 'blupi', code: 'de' },
        { hash: 'bef9df9c1ae3cf57', size: 538112, edition: 'blupi', code: 'fr' },
        { hash: 'f8f0339277cb092d', size: 534528, edition: 'eggbert', code: 'en' },
        { hash: 'ce7ac17f5f5dcd4c', size: 537088, edition: 'eggbert', code: 'de' },
        { hash: 'f7a88c99973366f9', size: 537088, edition: 'eggbert', code: 'es' },
        { hash: 'd0c7f8ae9ceb08c7', size: 537088, edition: 'eggbert', code: 'fr' },
        { hash: 'ce181f1e1c988a20', size: 536576, edition: 'eggbert', code: 'it' },
        { hash: '459defd64dd9b032', size: 536576, edition: 'eggbert', code: 'pt' },
    ],
    // The editions, told apart by IMAGE08\INIT.BLP; the version their title screen shows.
    titles: [
        { hash: 'e9654ea706e78a9b', edition: 'blupi', version: 'Version 1.0', credit: '' },
        { hash: '847cfb0febbd955a', edition: 'eggbert', version: 'Version 1.1', credit: '' },
    ],
    // The built-in packs (port/languages/), by edition.
    packs: {
        blupi: ['sb1-blupi-us.txt', 'sb1-blupi-de.txt', 'sb1-blupi-fr.txt'],
        eggbert: ['sb1-eggbert-en.txt', 'sb1-eggbert-de.txt', 'sb1-eggbert-es.txt', 'sb1-eggbert-fr.txt',
            'sb1-eggbert-it.txt', 'sb1-eggbert-pt.txt'],
    },
};
