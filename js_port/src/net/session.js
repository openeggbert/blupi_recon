// The session layer of the SDL3 port (port/common/net/session.cpp), relay transport only (a browser
// has no UDP): the envelope (magic, protocol, version, kind, epoch, origin, sequence, tick, length,
// content), the host's admission of members (Hello, Welcome, Members, Gone, Refuse), the host
// relaying lobby traffic, and in play every member's messages fanned out by the server (route 2).
// Byte for byte what the native clients send, so a browser and a desktop program share a session.

const MAGIC = 0x4e455431;
const K = { Hello: 1, Welcome: 2, Refuse: 3, Members: 4, Data: 5, Query: 6, Answer: 7, Gone: 8 };
const HEADER = 44;
const MAX_QUEUE = 1024;
const RELAY_RELIABLE = 1, RELAY_FANNED_OUT = 2;

const put = (b, at, n) => { for (let i = 0; i < 4; i++) b[at + i] = (n >>> (8 * i)) & 0xff; };
const get = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const isText = (b, at, n) => {
    if (n <= 0 || n > 100 || b[at + n - 1] !== 0) return false;
    for (let i = 0; i < n - 1; i++) if (b[at + i] === 0) return false;
    return true;
};
const textOf = (b, at) => {
    let s = '';
    for (let i = at; i < b.length && b[i] !== 0; i++) s += String.fromCharCode(b[i]);
    return s;
};
const bytesOf = (s) => {
    const out = new Uint8Array(s.length + 1);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
};

export class Session {
    constructor(protocol, version, relay, log = () => {}) {
        this.protocol = protocol >>> 0;
        this.version = version >>> 0;
        this.relay = relay;
        this.log = log;
        this.content = 0n;
        this.tick = 0;
        this.reset();
    }

    reset() {
        this.epoch = 0;
        this.id = 0;
        this.nextId = 2;
        this.sequence = 0;
        this.relayHost = 0;
        this.host = false;
        this.active = false;
        this.started = false;
        this.name = '';
        this.player = '';
        this.error = '';
        this.members = [0, 0, 0, 0];
        this.connections = [0, 0, 0, 0];
        this.peers = new Map();          // relay connection -> {id, count, since}
        this.incoming = [];
        this.departures = [];
        this.received = new Map();
        this.synced = false;
    }

    setContent(fingerprint) { this.content = BigInt.asUintN(64, fingerprint); }

    packet(kind, origin, seq, body) {
        const n = body ? body.length : 0;
        const b = new Uint8Array(HEADER + n);
        put(b, 0, MAGIC); put(b, 4, this.protocol); put(b, 8, this.version); put(b, 12, kind);
        put(b, 16, this.epoch); put(b, 20, origin); put(b, 24, seq); put(b, 28, this.tick); put(b, 32, n);
        put(b, 36, Number(this.content & 0xffffffffn)); put(b, 40, Number((this.content >> 32n) & 0xffffffffn));
        if (n) b.set(body, HEADER);
        return b;
    }

    write(to, b, reliable = true) {
        const payload = new Uint8Array(b.length + 1);
        payload[0] = reliable ? 1 : 0;
        payload.set(b, 1);
        return this.host ? this.relay.data(1, to, payload, reliable) : this.relay.data(0, 0, payload, reliable);
    }

    broadcast(b, reliable = true, except = 0) {
        for (const [peer, state] of this.peers) {
            if (state.id && peer !== except && !this.write(peer, b, reliable)) this.fail('reliable enqueue failed');
        }
    }

    fanOut(b, reliable) {
        const payload = new Uint8Array(b.length + 1);
        payload[0] = (reliable ? RELAY_RELIABLE : 0) | RELAY_FANNED_OUT;
        payload.set(b, 1);
        return this.relay.data(2, 0, payload, reliable);
    }

    fail(why) {
        if (this.active) this.departures.push({ member: 1, hostLost: true });
        this.active = false;
        this.error = why;
    }

    membership() {
        const b = new Uint8Array(48);
        for (let i = 0; i < 4; i++) {
            put(b, 4 * i, this.members[i]);
            put(b, 16 + 4 * i, this.members[i] === this.id ? this.sequence : this.members[i] ? (this.received.get(this.members[i]) || 0) : 0);
            for (const [peer, state] of this.peers) if (this.members[i] && state.id === this.members[i]) put(b, 32 + 4 * i, peer);
        }
        this.broadcast(this.packet(K.Members, 1, 0, b));
    }

    reject(peer, why) {
        this.write(peer, this.packet(K.Refuse, 1, 0, bytesOf(why)));
        this.relay.refuse(peer);
    }

    memberLeft(peer) {
        const state = this.peers.get(peer);
        if (!state) return;
        this.peers.delete(peer);
        const gone = state.id;
        if (!gone) return;
        this.departures.push({ member: gone, hostLost: false });
        const body = new Uint8Array(4);
        put(body, 0, gone);
        this.broadcast(this.packet(K.Gone, 1, 0, body));
        for (let i = 0; i < 4; i++) if (this.members[i] === gone) this.members[i] = 0;
        this.membership();
    }

    accept(peer, b, reliable, fannedOut = false) {
        const n = b.length;
        if (n < HEADER || get(b, 0) !== MAGIC || get(b, 32) !== n - HEADER) return;
        const kind = get(b, 12), origin = get(b, 20), seq = get(b, 24);
        const length = n - HEADER;
        if (get(b, 4) !== this.protocol || get(b, 8) !== this.version) {
            if (this.host) this.reject(peer, 'protocol/version mismatch');
            else if (kind === K.Refuse) this.error = 'protocol/version mismatch';
            return;
        }
        const content = BigInt(get(b, 36)) | (BigInt(get(b, 40)) << 32n);
        if (content !== this.content && kind !== K.Refuse && kind !== K.Query) {
            if (this.host) this.reject(peer, 'different game edition or multiplayer maps');
            return;
        }
        if (this.host && (kind === K.Hello || kind === K.Query)) {
            if (!isText(b, HEADER, length)) { this.reject(peer, 'invalid name'); return; }
            let state = this.peers.get(peer);
            if (!state) { state = { id: 0, count: 0, since: Date.now() }; this.peers.set(peer, state); }
            if (state.id) return;
            if (this.started) { this.reject(peer, 'session started'); return; }
            const slot = this.members.indexOf(0);
            if (slot < 0 && kind !== K.Query) { this.reject(peer, 'session full'); return; }
            let assigned = 0;
            if (kind === K.Hello) {
                assigned = this.nextId++;
                this.members[slot] = assigned;
                state.id = assigned;
            }
            const nameBytes = bytesOf(this.name);
            const welcome = new Uint8Array(20 + nameBytes.length);
            put(welcome, 0, assigned);
            for (let i = 0; i < 4; i++) put(welcome, 4 + 4 * i, this.members[i]);
            welcome.set(nameBytes, 20);
            this.write(peer, this.packet(kind === K.Query ? K.Answer : K.Welcome, 1, kind === K.Query ? 0 : this.sequence, welcome));
            if (kind !== K.Query) this.membership();
            return;
        }
        if (!this.host && kind === K.Refuse) {
            if (isText(b, HEADER, length)) this.error = textOf(b, HEADER);
            return;
        }
        if (!this.host && kind === K.Welcome && length >= 21 && length <= 120 && isText(b, HEADER + 20, length - 20)) {
            this.id = get(b, HEADER);
            this.epoch = get(b, 16);
            this.name = textOf(b, HEADER + 20);
            for (let i = 0; i < 4; i++) this.members[i] = get(b, HEADER + 4 + 4 * i);
            this.received.set(1, get(b, 24));
            this.active = this.id > 1 && this.members[0] === 1 && this.members.includes(this.id);
            return;
        }
        if (get(b, 16) !== this.epoch || !this.active) return;
        if (!this.host && kind === K.Members && origin === 1 && length === 48) {
            for (let i = 0; i < 4; i++) {
                this.members[i] = get(b, HEADER + 4 * i);
                this.connections[i] = get(b, HEADER + 32 + 4 * i);
            }
            if (!this.synced) {
                for (let i = 0; i < 4; i++) {
                    const member = this.members[i], sent = get(b, HEADER + 16 + 4 * i);
                    if (member && member !== this.id && member <= 4) this.received.set(member, Math.max(this.received.get(member) || 0, sent));
                }
                this.synced = true;
            }
            return;
        }
        if (!this.host && kind === K.Gone && origin === 1 && length === 4) {
            this.departures.push({ member: get(b, HEADER), hostLost: false });
            return;
        }
        if (kind !== K.Data || length < 2 || length > 200 || seq === 0) return;
        if (this.host) {
            const state = this.peers.get(peer);
            if (!state || !state.id || origin !== state.id) return;
            if (Date.now() - state.since >= 1000) { state.count = 0; state.since = Date.now(); }
            if (++state.count > 512) { this.reject(peer, 'payload rate exceeded'); return; }
        } else if (origin === this.id || !this.members.includes(origin)) {
            return;
        } else if (peer !== this.relayHost) {
            // Straight from another member (route 2): only its own messages, from its own connection.
            const slot = this.members.indexOf(origin);
            if (!fannedOut || this.connections[slot] === 0 || this.connections[slot] !== peer) return;
        }
        let keep = true;
        if (this.incoming.length >= MAX_QUEUE) {
            if (!reliable) keep = false;
            else {
                const old = this.incoming.findIndex((m) => !m.reliable);
                if (old < 0) { this.fail('receive queue exceeded'); return; }
                this.incoming.splice(old, 1);
            }
        }
        if (keep) this.incoming.push({ origin, sequence: seq, tick: get(b, 28), reliable, bytes: b.slice(HEADER) });
        this.received.set(origin, Math.max(this.received.get(origin) || 0, seq));
        if (this.host && !fannedOut) this.broadcast(b.slice(), reliable, peer);
    }

    /** Hosts a session in the server's room (async: the server's SessionHosted). */
    async create(name, player) {
        this.close();
        if (!name || name.length > 99 || player.length > 19) return false;
        if (!this.relay.connected) { this.error = 'not connected to the server'; return false; }
        const instance = new Uint8Array(16);
        crypto.getRandomValues(instance);
        try {
            await this.relay.hostSession({ instance, maxPlayers: 4, name });
        } catch (e) {
            this.error = e.message;
            return false;
        }
        this.host = true;
        this.active = true;
        this.id = 1;
        this.members[0] = 1;
        this.name = name;
        this.player = player;
        this.epoch = (((Date.now() * 1000) >>> 0) | 1) >>> 0;
        return true;
    }

    /** Joins a listed session (async: SessionJoined, then the host's Welcome). */
    async join(ad, player, deadlineMs = 10000) {
        this.close();
        if (player.length > 19) return false;
        if (!this.relay.connected) { this.error = 'not connected to the server'; return false; }
        try {
            this.relayHost = await this.relay.joinSession(ad.instance);
        } catch (e) {
            this.error = e.message;
            return false;
        }
        this.player = player;
        this.write(this.relayHost, this.packet(K.Hello, 0, 0, bytesOf(player)));
        const deadline = Date.now() + deadlineMs;
        while (!this.active && !this.error && Date.now() < deadline) {
            this.service();
            if (this.active || this.error) break;
            await new Promise((r) => setTimeout(r, 10));
        }
        if (!this.active) {
            const error = this.error || 'join timed out';
            this.close();
            this.error = error;
            return false;
        }
        return true;
    }

    /** The room's sessions (async). */
    async list() {
        if (!this.relay.connected) return [];
        try {
            const sessions = await this.relay.listSessions();
            return sessions.map((s) => ({ relay: true, instance: s.instance, name: s.name }));
        } catch (e) {
            this.error = e.message;
            return [];
        }
    }

    service() {
        if (!(this.host || this.relayHost)) return;
        let e;
        while ((e = this.relay.next()) !== null) {
            if (e.kind === 'PeerJoined' && this.host) {
                this.relay.admit(e.connection);
                if (!this.peers.has(e.connection)) this.peers.set(e.connection, { id: 0, count: 0, since: Date.now() });
            } else if (e.kind === 'PeerLeft' && this.host) {
                this.memberLeft(e.connection);
            } else if (e.kind === 'SessionEnded') {
                this.fail(this.host ? 'the server ended the session' : 'host disconnected; host migration unsupported');
            } else if (e.kind === 'Deliver' && e.payload && e.payload.length) {
                const member = this.connections.includes(e.connection);
                if (this.host ? !this.peers.has(e.connection) : e.connection !== this.relayHost && !member) continue;
                this.accept(e.connection, e.payload.subarray(1), (e.payload[0] & RELAY_RELIABLE) !== 0, (e.payload[0] & RELAY_FANNED_OUT) !== 0);
            }
        }
    }

    send(data, reliable) {
        if (!this.active || data.length < 2 || data.length > 200) return false;
        const b = this.packet(K.Data, this.id, ++this.sequence, data);
        if (this.started) {
            if (!this.fanOut(b, reliable)) { this.fail('send enqueue failed'); return false; }
        } else if (this.host) {
            this.broadcast(b, reliable);
        } else if (!this.write(this.relayHost, b, reliable)) {
            this.fail('send enqueue failed');
            return false;
        }
        return this.active;
    }

    receive() {
        this.service();
        return this.incoming.length ? this.incoming.shift() : null;
    }

    departed() { return this.departures.length ? this.departures.shift() : null; }
    start() { this.started = true; }

    close() {
        if (this.relay.connected) {
            if (this.host) this.relay.closeSession();
            else if (this.relayHost) this.relay.leaveSession();
        }
        this.relay.dropEvents();
        this.reset();
    }

    knows(id) { return id !== 0 && this.members.includes(id); }
}
