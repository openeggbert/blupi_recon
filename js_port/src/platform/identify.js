// Target identification from the player's files, read only (an executable is hashed, never run).
//
// 1. The game root: the shortest folder holding data/config.def (a CD's root works too).
// 2. The game: data/demo200.blp is Speedy Blupi 1's attract demo, data/demo300.blp Speedy Blupi 2's
//    (the SDL3 port's markers, port/README.md).
// 3. The target: an executable (or the Eggbert Demo's WCSUP.DLL) whose SHA-256 is a targets.json
//    target's. Without one, the SDL3 port's evidence: the title image's FNV-1a 64 names the
//    edition, the installed executable's size and FNV-1a 64 the language; the June 1998 demo has a
//    single image\ folder. When the files leave more than one target possible, the page asks.

import { sha256Hex } from '../core/sha256.js';
import { fnv64Hex } from '../core/fnv.js';
import { TARGETS } from './targets.js';
import { catalog as sb1Catalog } from '../games/sb1/catalog.js';
import { catalog as sb2Catalog } from '../games/sb2/catalog.js';

const lower = (p) => p.toLowerCase();

/** Edition program key of an SB1 target (the SDL3 port's BLUPI_EDITION_KEY). */
export function editionKeyOf(targetId) {
    if (targetId === 'sb1/eggbert/demo') return 1;
    if (targetId === 'sb1/eggbert/value') return 2;
    if (targetId === 'sb1/blupi/demo') return 3;
    return 0;
}

/** The language pack a target installs (its own language; demos: the edition's English). */
export function packCodeOf(target) {
    if (target.language === 'demo' || target.language === 'value') return target.edition === 'eggbert' ? 'en' : 'us';
    return target.language;
}

/**
 * files: [{path ('/'-separated, relative), size?, bytes(): Uint8Array}].
 * Returns { ok, root, game, target, candidates, evidence: [strings], reason }.
 */
export function identify(files) {
    const evidence = [];
    const byPath = new Map(files.map((f) => [lower(f.path), f]));
    // 1. Game roots.
    const roots = [];
    for (const f of files) {
        const p = lower(f.path);
        if (p === 'data/config.def' || p.endsWith('/data/config.def')) roots.push(f.path.slice(0, f.path.length - 'data/config.def'.length));
    }
    roots.sort((a, b) => a.length - b.length);
    if (!roots.length) return { ok: false, reason: 'no DATA/config.def: not a Speedy Blupi or Speedy Eggbert folder', evidence };
    const root = roots[0];
    const at = (rel) => byPath.get(lower(root + rel)) || null;

    // 2. The game.
    let game = null;
    if (at('data/demo200.blp')) game = 'sb1';
    else if (at('data/demo300.blp')) game = 'sb2';
    if (!game) return { ok: false, root, reason: 'DATA has neither demo200.blp (Speedy Blupi 1) nor demo300.blp (Speedy Blupi 2)', evidence };
    evidence.push(`game ${game}: data/${game === 'sb1' ? 'demo200' : 'demo300'}.blp`);

    // 3. Executables in the root (and one folder below it, as on a CD).
    const exes = files.filter((f) => {
        const p = lower(f.path);
        if (!p.startsWith(lower(root))) return false;
        const rest = p.slice(root.length);
        if (rest.split('/').length > 2) return false;
        return p.endsWith('.exe') || p.endsWith('.dll');
    });
    const matches = [];
    const fnvs = [];
    for (const f of exes) {
        const bytes = f.bytes();
        if (bytes.length > 8 * 1024 * 1024) continue;
        const sha = sha256Hex(bytes);
        const t = TARGETS.find((x) => x.sha256 === sha && x.game === game);
        if (t && !matches.includes(t)) {
            matches.push(t);
            evidence.push(`${f.path}: SHA-256 ${sha.slice(0, 16)}... = ${t.id}`);
        }
        fnvs.push({ path: f.path, size: bytes.length, fnv: fnv64Hex(bytes) });
    }
    const candidates = TARGETS.filter((t) => t.game === game);
    if (matches.length === 1) return { ok: true, root, game, target: matches[0], candidates, evidence };
    if (matches.length > 1) {
        return { ok: false, root, game, candidates: matches, evidence, reason: 'several known executables: choose the target' };
    }

    // 4. Evidence without a known executable: the edition by its title image, the language by an
    // executable's size and FNV in the SDL3 port's build catalogue.
    {
        const catalog = game === 'sb1' ? sb1Catalog : sb2Catalog;
        const june = game === 'sb1' && at('image/init.blp') && !at('image08/init.blp');
        if (june) {
            evidence.push('a single image\\ folder: the June 1998 demo');
            return { ok: true, root, game, target: TARGETS.find((t) => t.id === 'sb1/blupi/demo'), candidates, evidence };
        }
        const title = at('image08/init.blp');
        let edition = null;
        if (title) {
            const h = fnv64Hex(title.bytes());
            const t = catalog.titles.find((x) => x.hash === h);
            if (t) {
                edition = t.edition;
                evidence.push(`IMAGE08\\INIT.BLP FNV ${h}: ${t.edition}`);
            }
        }
        let code = null;
        for (const e of fnvs) {
            const b = catalog.builds.find((x) => x.hash === e.fnv && x.size === e.size);
            if (b && (!edition || b.edition === edition)) {
                code = b.code;
                edition = b.edition;
                evidence.push(`${e.path}: ${b.edition} ${b.code} (size and FNV)`);
            }
        }
        if (edition) {
            const lang = code || (edition === 'eggbert' || game === 'sb2' ? 'en' : 'us');
            const t = TARGETS.find((x) => x.id === `${game}/${edition}/${lang}`);
            const options = TARGETS.filter((x) => x.game === game && x.edition === edition);
            if (t && (code || options.length === 1)) return { ok: true, root, game, target: t, candidates: options, evidence };
            return { ok: false, root, game, candidates: options, guess: t, evidence, reason: 'edition known, executable not found: choose the target' };
        }
    }
    return { ok: false, root, game, candidates, evidence, reason: 'no known executable: choose the target' };
}
