// IndexedDB storage of the player's games, saves and settings (the browser's own copy: the page
// never writes to the player's folder).
//
//   games     key: game id (the target id)  -> {id, title, files: [{path, size}], evidence, importedAt}
//   files     key: `${gameId}\n${path}`      -> ArrayBuffer (the game's data, as imported)
//   user      key: `${gameId}\n${path}`      -> Uint8Array (what the game writes: config, saves, missions)
//   settings  key: name                      -> any (page settings, per game under `${gameId}:...`)
//   assets    key: name                      -> ArrayBuffer (a SoundFont the player chose)

const DB_NAME = 'blupi-js';
const DB_VERSION = 1;
const STORES = ['games', 'files', 'user', 'settings', 'assets'];

function request(r) {
    return new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}

function done(tx) {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    });
}

export class Storage {
    static async open() {
        const open = indexedDB.open(DB_NAME, DB_VERSION);
        open.onupgradeneeded = () => {
            const db = open.result;
            for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
        };
        const db = await request(open);
        const s = new Storage();
        s.db = db;
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        return s;
    }

    async get(store, key) {
        return request(this.db.transaction(store).objectStore(store).get(key));
    }

    async put(store, key, value) {
        const tx = this.db.transaction(store, 'readwrite');
        tx.objectStore(store).put(value, key);
        return done(tx);
    }

    async delete(store, key) {
        const tx = this.db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        return done(tx);
    }

    async games() {
        return request(this.db.transaction('games').objectStore('games').getAll());
    }

    /** All entries of a game in a store: [{path, value}]. */
    async entries(store, gameId) {
        const range = IDBKeyRange.bound(gameId + '\n', gameId + '\n\uffff');
        const tx = this.db.transaction(store);
        const os = tx.objectStore(store);
        const [keys, values] = await Promise.all([request(os.getAllKeys(range)), request(os.getAll(range))]);
        return keys.map((k, i) => ({ path: k.slice(gameId.length + 1), value: values[i] }));
    }

    /** Stores an imported game (replacing an earlier import of the same id), files in batches. */
    async saveGame(meta, files, progress) {
        await this.removeGame(meta.id, false);
        let done_ = 0;
        const total = files.reduce((s, f) => s + f.size, 0);
        for (let i = 0; i < files.length; i += 32) {
            const batch = files.slice(i, i + 32);
            const data = await Promise.all(batch.map((f) => f.read()));
            const tx = this.db.transaction('files', 'readwrite');
            const os = tx.objectStore('files');
            batch.forEach((f, k) => os.put(data[k], meta.id + '\n' + f.path));
            await done(tx);
            done_ += batch.reduce((s, f) => s + f.size, 0);
            if (progress) progress(done_, total);
        }
        await this.put('games', meta.id, meta);
    }

    async removeGame(gameId, withSaves = true) {
        const range = IDBKeyRange.bound(gameId + '\n', gameId + '\n\uffff');
        const stores = withSaves ? ['games', 'files', 'user'] : ['games', 'files'];
        const tx = this.db.transaction(stores, 'readwrite');
        tx.objectStore('games').delete(gameId);
        tx.objectStore('files').delete(range);
        if (withSaves) tx.objectStore('user').delete(range);
        return done(tx);
    }

    async writeUser(gameId, path, bytes) { return this.put('user', gameId + '\n' + path, bytes); }
    async removeUser(gameId, path) { return this.delete('user', gameId + '\n' + path); }
}
