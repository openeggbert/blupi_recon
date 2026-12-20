// Importing the player's game folder: a directory <input>, the File System Access picker or a
// dropped folder. Only what the game reads is kept (its DATA, IMAGE*, SOUND and MUSIC folders, a
// CD language folder's SOUND, and executables up to 8 MiB, which are hashed to identify the target
// and never run). Movies are skipped (the port plays none).

import { identify } from './identify.js';

const GAME_DIRS = new Set(['data', 'image', 'image08', 'image16', 'sound', 'music', 'languages']);
const MAX_EXE = 8 << 20;

/** Whether a file (relative to the game root) is kept. */
export function wanted(relative, size) {
    const parts = relative.toLowerCase().split('/');
    const name = parts[parts.length - 1];
    if (name.endsWith('.avi') || name.endsWith('.smk')) return false;
    if (parts.length === 1) return /\.(exe|dll)$/.test(name) && size <= MAX_EXE;
    if (GAME_DIRS.has(parts[0])) return true;
    if (parts.length >= 3 && GAME_DIRS.has(parts[1])) return parts[1] === 'sound';
    return parts.length === 2 && /\.(exe|dll)$/.test(name) && size <= MAX_EXE;
}

/** From an <input type=file webkitdirectory>: [{path, size, read()}], paths without the picked folder's name. */
export function filesFromInput(fileList) {
    return Array.from(fileList).map((f) => {
        const rel = f.webkitRelativePath || f.name;
        return { path: rel.slice(rel.indexOf('/') + 1), size: f.size, read: () => f.arrayBuffer() };
    });
}

/** From a FileSystemDirectoryHandle (showDirectoryPicker) or a dropped entry. */
export async function filesFromHandle(dir, prefix = '', out = []) {
    for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'directory') await filesFromHandle(handle, prefix + name + '/', out);
        else {
            const file = await handle.getFile();
            out.push({ path: prefix + name, size: file.size, read: () => file.arrayBuffer() });
        }
    }
    return out;
}

/** From a drop's DataTransferItemList (webkitGetAsEntry). */
export async function filesFromDrop(items) {
    const out = [];
    const walk = (entry, prefix) => new Promise((resolve) => {
        if (entry.isFile) {
            entry.file((file) => {
                out.push({ path: prefix + entry.name, size: file.size, read: () => file.arrayBuffer() });
                resolve();
            }, () => resolve());
        } else if (entry.isDirectory) {
            const reader = entry.createReader();
            const all = [];
            const next = () => reader.readEntries(async (batch) => {
                if (!batch.length) {
                    for (const e of all) await walk(e, prefix + entry.name + '/');
                    resolve();
                } else {
                    all.push(...batch);
                    next();
                }
            }, () => resolve());
            next();
        } else resolve();
    });
    const entries = Array.from(items).map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    for (const e of entries) await walk(e, '');
    // A single dropped folder: paths relative to it.
    if (entries.length === 1 && entries[0].isDirectory) {
        const p = entries[0].name + '/';
        for (const f of out) if (f.path.startsWith(p)) f.path = f.path.slice(p.length);
    }
    return out;
}

/**
 * Identifies picked files and keeps the wanted ones. Executables are read for their hash here.
 * Returns {identification, root, files: [{path (relative to root), size, read()}]}.
 */
export async function examine(files) {
    const exeData = new Map();
    for (const f of files) {
        const l = f.path.toLowerCase();
        if ((l.endsWith('.exe') || l.endsWith('.dll')) && f.size <= MAX_EXE && l.split('/').length <= 4) {
            exeData.set(f.path, new Uint8Array(await f.read()));
        }
    }
    // Small files the identification reads (title images) are read on demand, synchronously from a cache.
    const smalls = new Map();
    for (const f of files) {
        const l = f.path.toLowerCase();
        if (l.endsWith('init.blp')) smalls.set(f.path, new Uint8Array(await f.read()));
    }
    const view = files.map((f) => ({
        path: f.path,
        size: f.size,
        bytes: () => exeData.get(f.path) || smalls.get(f.path) || new Uint8Array(0),
    }));
    const identification = identify(view);
    const root = identification.root || '';
    const kept = files
        .filter((f) => f.path.toLowerCase().startsWith(root.toLowerCase()))
        .map((f) => ({ ...f, path: f.path.slice(root.length) }))
        .filter((f) => wanted(f.path, f.size));
    return { identification, root, files: kept };
}
