// The game's file system, as the SDL3 port maps it (port/common/platform/vfs.cpp):
//   data root  the player's original files, read-only, looked up case-insensitively;
//   user root  every write lands here (saves, player info, user missions, recorded demos);
//              reads look here first, so a user file shadows the data file of the same name.
// Historical paths use backslashes ("data\\world001.blp", "\\User\\x.xch"); a drive letter
// has no meaning inside the roots.
//
// Storage is in memory (Maps of path -> bytes); src/platform/storage.js loads the data root from
// IndexedDB in the browser and tools load it from disk in Node. A write calls onWrite(path, bytes)
// so the user root can be persisted; a removal calls onRemove(path).

export function splitPath(gamePath) {
    let p = gamePath || '';
    if (p.length >= 2 && /[A-Za-z]/.test(p[0]) && p[1] === ':') p = p.slice(2);
    const parts = [];
    for (const raw of p.split(/[\\/]/)) {
        if (raw === '' || raw === '.') continue;
        if (raw === '..') { parts.pop(); continue; }
        parts.push(raw);
    }
    return parts;
}

export function keyOf(gamePath) { return splitPath(gamePath).join('/').toLowerCase(); }

function wildcard(pattern, s) {
    const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
    return re.test(s);
}

export class Vfs {
    constructor() {
        this.data = new Map();      // key -> {name (original spelling of the path), bytes}
        this.language = new Map();  // optional middle root (a CD's language folder)
        this.user = new Map();
        this.onWrite = null;
        this.onRemove = null;
    }

    /** Adds a data-root file; path uses '/' and the original spelling. */
    addData(path, bytes) { this.data.set(path.toLowerCase(), { name: path, bytes }); }
    addLanguage(path, bytes) { this.language.set(path.toLowerCase(), { name: path, bytes }); }
    addUser(path, bytes) { this.user.set(path.toLowerCase(), { name: path, bytes }); }

    /** The bytes of an existing file (user, language, then data root), or null. */
    read(gamePath) {
        const k = keyOf(gamePath);
        const e = this.user.get(k) || this.language.get(k) || this.data.get(k);
        return e ? e.bytes : null;
    }

    exists(gamePath) { return this.read(gamePath) !== null; }

    /** Writes a whole user file. */
    write(gamePath, bytes) {
        const parts = splitPath(gamePath);
        const k = parts.join('/').toLowerCase();
        const old = this.user.get(k);
        const name = old ? old.name : parts.join('/');
        const copy = new Uint8Array(bytes);
        this.user.set(k, { name, bytes: copy });
        if (this.onWrite) this.onWrite(name, copy);
    }

    /** Removes a user file (data files are never deleted). */
    remove(gamePath) {
        const k = keyOf(gamePath);
        const e = this.user.get(k);
        if (!e) return false;
        this.user.delete(k);
        if (this.onRemove) this.onRemove(e.name);
        return true;
    }

    /**
     * Names of the files matching "dir\\*.ext" in either root (user root first), de-duplicated
     * case-insensitively.
     */
    list(gamePattern) {
        const parts = splitPath(gamePattern);
        const pattern = parts.pop() || '*';
        const dir = parts.join('/').toLowerCase();
        const seen = new Set();
        const out = [];
        for (const root of [this.user, this.language, this.data]) {
            for (const [k, e] of root) {
                const slash = k.lastIndexOf('/');
                const d = slash < 0 ? '' : k.slice(0, slash);
                if (d !== dir) continue;
                const name = e.name.slice(e.name.lastIndexOf('/') + 1);
                if (!wildcard(pattern, name) || seen.has(name.toLowerCase())) continue;
                seen.add(name.toLowerCase());
                out.push(name);
            }
        }
        return out;
    }

    /** C stdio fopen over the roots ("rb", "wb", "ab", "r+b"...). Returns a CFile or null. */
    fopen(gamePath, mode) {
        const write = /[wa+]/.test(mode);
        if (!write) {
            const bytes = this.read(gamePath);
            return bytes ? new CFile(this, gamePath, bytes, false) : null;
        }
        let initial = new Uint8Array(0);
        if (/[a+]/.test(mode)) {
            const existing = this.read(gamePath);
            if (existing) initial = new Uint8Array(existing);
            else if (mode.includes('+') && !mode.includes('w') && !mode.includes('a')) return null;
        }
        const f = new CFile(this, gamePath, initial, true);
        if (mode.includes('a')) f.pos = initial.length;
        if (mode.includes('w')) f.dirty = true;
        return f;
    }
}

/** A C FILE: fread/fwrite/fseek/ftell/fclose over a byte buffer. */
export class CFile {
    constructor(vfs, path, bytes, writable) {
        this.vfs = vfs;
        this.path = path;
        this.buffer = bytes;
        this.length = bytes.length;
        this.pos = 0;
        this.writable = writable;
        this.dirty = false;
    }

    /** Reads up to n bytes into target (a Uint8Array) at offset; returns the count read. */
    readInto(target, offset, n) {
        const count = Math.max(0, Math.min(n, this.length - this.pos));
        target.set(this.buffer.subarray(this.pos, this.pos + count), offset);
        this.pos += count;
        return count;
    }

    /** fread(ptr, size, count): returns the number of whole items read. */
    fread(target, size, count, offset = 0) {
        const n = this.readInto(target, offset, size * count);
        return Math.floor(n / size);
    }

    /** Reads n bytes as a new array (shorter at the end of the file). */
    read(n) {
        const out = new Uint8Array(Math.max(0, Math.min(n, this.length - this.pos)));
        this.readInto(out, 0, out.length);
        return out;
    }

    fwrite(source, size, count, offset = 0) {
        if (!this.writable) return 0;
        const n = size * count;
        const end = this.pos + n;
        if (end > this.buffer.length) {
            const grown = new Uint8Array(Math.max(end, this.buffer.length * 2, 256));
            grown.set(this.buffer.subarray(0, this.length));
            this.buffer = grown;
        }
        this.buffer.set(source.subarray(offset, offset + n), this.pos);
        this.pos = end;
        if (end > this.length) this.length = end;
        this.dirty = true;
        return count;
    }

    fseek(offset, whence = 0) {
        const base = whence === 0 ? 0 : whence === 1 ? this.pos : this.length;
        this.pos = Math.max(0, base + offset);
        return 0;
    }

    ftell() { return this.pos; }

    fclose() {
        if (this.writable && this.dirty) this.vfs.write(this.path, this.buffer.subarray(0, this.length));
        this.dirty = false;
        return 0;
    }
}

export const SEEK_SET = 0, SEEK_CUR = 1, SEEK_END = 2;
