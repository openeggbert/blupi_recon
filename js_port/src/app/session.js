// A game session: the player's files identified, the file system and language service set up,
// the game's objects created and initialised (the SDL3 port's BlupiMain before its loop). Platform
// neutral; the browser adds presentation, audio, input and storage around it (src/main.js).

import { Vfs } from '../platform/vfs.js';
import { identify, editionKeyOf, packCodeOf } from '../platform/identify.js';
import { LanguageService } from '../platform/language.js';
import { TARGETS } from '../platform/targets.js';

/**
 * opts: { files: [{path, bytes()}], userFiles, colorDepth, language, targetId (override),
 *         readPack(name) -> text, log, info, onUserWrite(path, bytes), onUserRemove(path),
 *         headless, audio, music, host, netBackend }
 */
export async function createSession(opts) {
    const id = identify(opts.files);
    let target = id.target || null;
    if (opts.targetId) target = TARGETS.find((t) => t.id === opts.targetId) || target;
    if (!target && id.guess) target = id.guess;
    if (!target) throw Object.assign(new Error(id.reason || 'unknown game data'), { identification: id });

    const vfs = new Vfs();
    const root = id.root || '';
    for (const f of opts.files) {
        if (!f.path.toLowerCase().startsWith(root.toLowerCase())) continue;
        const rel = f.path.slice(root.length);
        // Data is read lazily: big folders stay cheap until the game opens a file.
        let cached = null;
        const entry = { name: rel };
        Object.defineProperty(entry, 'bytes', { get() { if (cached === null) cached = f.bytes(); return cached; } });
        vfs.data.set(rel.toLowerCase(), entry);
    }
    for (const f of opts.userFiles || []) vfs.addUser(f.path, f.bytes());
    if (opts.onUserWrite) vfs.onWrite = opts.onUserWrite;
    if (opts.onUserRemove) vfs.onRemove = opts.onUserRemove;

    if (target.game === 'sb1') {
        const { createSb1 } = await import('../games/sb1/session_sb1.js');
        return createSb1({ ...opts, vfs, target, identification: id, editionKey: editionKeyOf(target.id), packCode: packCodeOf(target) });
    }
    const { createSb2 } = await import('../games/sb2/session_sb2.js');
    return createSb2({ ...opts, vfs, target, identification: id, packCode: packCodeOf(target) });
}

export { LanguageService };
