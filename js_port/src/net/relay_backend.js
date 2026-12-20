// CNetwork's backend through a Free Direct server: the SDL3 port's adapter (port/common/net/
// cnetwork.cpp) over session.js and relay.js. It keeps the adapter's rules: the content fingerprint
// and compatibility identity, the lobby and gameplay queues, validation on send and receive, the
// original departure messages generated for members that leave (LEAVE in the lobby, ABANDON in play;
// host migration unsupported).
//
// The game calls CNetwork synchronously (EnumSessions, JoinSession, CreateSession inside ChangePhase).
// A browser cannot block, so the messages that lead there are held back while the asynchronous work
// runs (intercept: the session screen's refresh, join and create), then posted again; the
// synchronous calls then read the prepared results.

import { OfflineBackend } from './backend.js';
import { Session } from './session.js';
import { RelayClient, serverUrl, roomId, roomIdText } from './relay.js';
import { Classify, Validate, Canonicalise, Version } from './game_protocol.js';
import { Fnv64, FNV_PORT } from '../core/fnv.js';
import { PostMessage } from '../platform/messages.js';

export class RelayBackend extends OfflineBackend {
    /**
     * providers: ProviderList. game: {rules, edition (), readFile(name) -> Uint8Array|null,
     * phases: {refresh, join, create}, event (), decor (), log(text)}.
     * options: {server, room, password, auto (submit the server screen at once), securePage,
     * requestServer(defaults) -> Promise<{server, room}|null>, roomCreated(id, url)}.
     */
    constructor(providers, game, options = {}) {
        super(providers);
        this.game = game;
        this.options = options;
        this.relay = new RelayClient((t) => this.note(t));
        this.session = null;
        this.kind = null;
        this.content = 0n;
        this.listed = [];
        this.lobby = [];
        this.gameplay = [];
        this.started = false;
        this.departed = new Set();
        this.leaving = new Set();
        this.rejected = new Map();
        this.pending = new Set();     // messages being prepared
        this.pass = new Set();        // prepared messages to let through once
        this.prepared = { join: null, create: null };
        this.busy = false;
        this.serverUrl = '';
    }

    note(text) { this.game.log('network: ' + text); }

    // --- provider and server ---------------------------------------------------------------------

    createProvider(network, index) {
        const kind = this.list.kind(index);
        if (kind !== 'server') {
            this.note('this provider needs UDP, which the JS port cannot use; choose the Free Direct server');
            return false;
        }
        this.kind = kind;
        this.content = this.contentFingerprint();
        const rules = this.game.rules;
        if (!this.session) this.session = new Session(rules.protocol, Version, this.relay, (t) => this.note(t));
        this.session.setContent(this.content);
        this.note(`provider Free Direct server; content ${this.content.toString(16).padStart(16, '0')}`);
        this.openServerScreen();
        return true;
    }

    /** What every peer must share: game and edition, and the multiplayer maps as the game loads them. */
    contentFingerprint() {
        const rules = this.game.rules;
        const h = new Fnv64(FNV_PORT);
        const name = `${rules.game}/${this.game.edition()}`;
        const nb = new Uint8Array(name.length + 1);
        for (let i = 0; i < name.length; i++) nb[i] = name.charCodeAt(i);
        h.bytes(nb);
        for (let map = rules.worldBase + 1; map <= rules.worldBase + rules.maps; map++) {
            const bytes = this.game.readFile(`data\\world${String(map).padStart(3, '0')}.blp`);
            let size = 0;
            if (bytes) {
                h.bytes(bytes);
                size = bytes.length;
            }
            h.size(size);
        }
        return BigInt('0x' + h.hex());
    }

    compat() {
        const rules = this.game.rules;
        return `blupi-sdl3/${rules.game}/${this.game.edition()}/${rules.protocol >>> 0}.${Version}/${this.content.toString(16).padStart(16, '0')}`;
    }

    /** The server screen: an HTML dialog in the browser; in tests the options submit it at once. */
    async openServerScreen() {
        let choice;
        if (this.options.auto || !this.options.requestServer) choice = { server: this.options.server || '', room: this.options.room || '' };
        else choice = await this.options.requestServer({ server: this.options.server || '', room: this.options.room || '' }, (s, r) => this.setServer(s, r));
        if (!choice) return;
        if (this.options.auto) {
            const error = await this.setServer(choice.server, choice.room);
            if (error) { this.note('server: ' + error); return; }
        }
        // The session screen's own refresh, as the SDL3 port's server screen posts it.
        PostMessage(null, this.game.phases.refresh, 0, 0);
    }

    /** Connects (unless connected to that server) and enters the room (empty: creates one). Returns an error or null. */
    async setServer(server, room) {
        const url = serverUrl(server, this.options.securePage);
        if (!url) return 'This is not a server address.';
        const create = !room;
        let id = null;
        if (!create) {
            id = roomId(room);
            if (!id) return 'This is not a room ID.';
        }
        try {
            if (!this.relay.connected || this.relay.url !== url) {
                await this.relay.connect(url, this.options.password || '', this.compat());
                this.note('server ' + url);
            }
            if (create) await this.relay.createRoom();
            else await this.relay.joinRoom(id);
        } catch (e) {
            this.note('server: ' + e.message);
            return e.message;
        }
        this.serverUrl = url;
        // The next server screen offers the same server and room (joining it again after a lost
        // connection, as the page's disconnect notice says).
        this.options.server = server;
        this.options.room = roomIdText(roomId(this.relay.room) || this.relay.room || '');
        this.note(create ? 'server room created' : 'server room joined');
        if (create && this.options.roomCreated) this.options.roomCreated(roomIdText(roomId(this.relay.room) || this.relay.room), url);
        return null;
    }

    // --- the held-back messages --------------------------------------------------------------------

    intercept(msg) {
        const p = this.game.phases;
        const m = msg.message >>> 0;
        if (m !== p.refresh && m !== p.join && m !== p.create) return false;
        if (this.kind !== 'server') return false;
        if (this.pass.has(m)) { this.pass.delete(m); return false; }
        if (this.pending.has(m)) return true;
        const ev = this.game.event();
        if (m === p.create && (!ev || ev.m_textInput.length === 0)) return false;
        this.pending.add(m);
        const done = () => {
            this.pending.delete(m);
            this.pass.add(m);
            PostMessage(null, m, msg.wParam, msg.lParam);
        };
        if (m === p.refresh) {
            this.refreshList().finally(done);
        } else if (m === p.join) {
            const index = ev.m_fileIndex, ad = this.listed[index];
            this.prepared.join = null;
            if (!ad) { done(); return true; }
            this.session.join(ad, ev.m_name.slice(0, 19), 10000).then((ok) => {
                this.prepared.join = { index, ok };
                if (!ok) this.note(this.session.error);
            }).finally(done);
        } else if (m === p.create) {
            this.prepared.create = null;
            this.session.create(ev.m_textInput, ev.m_name.slice(0, 19)).then((ok) => {
                this.prepared.create = { ok };
                if (!ok) this.note(this.session.error);
            }).finally(done);
        }
        return true;
    }

    async refreshList() {
        if (!this.session || !this.relay.connected) { this.listed = []; return; }
        this.listed = await this.session.list();
    }

    // --- CNetwork ----------------------------------------------------------------------------------

    enumSessions(network) {
        if (this.kind !== 'server') return null;
        this.note(this.listed.length ? 'enumerated session' : 'enumerated no sessions');
        return this.listed.map((s) => s.name.slice(0, 99));
    }

    joinSession(network, index, name) {
        const p = this.prepared.join;
        this.prepared.join = null;
        if (!p || p.index !== index || !p.ok) return false;
        network.m_dpid = this.session.id;
        network.m_bHost = 0;
        this.resetGame();
        this.note('joined session');
        return true;
    }

    createSession(network, sessionName, playerName) {
        const p = this.prepared.create;
        this.prepared.create = null;
        if (!p || !p.ok) return false;
        network.m_dpid = this.session.id;
        network.m_bHost = 1;
        this.resetGame();
        this.note('created session');
        return true;
    }

    resetGame() {
        this.started = false;
        this.departed.clear();
        this.leaving.clear();
        this.lobby = [];
        this.gameplay = [];
    }

    context(network, origin, reliable, trusted = false) {
        const players = [];
        for (let i = 0; i < 4; i++) {
            const p = network.m_players[i];
            players.push({ present: p.bIsPresent !== 0, ready: p.ready !== 0, id: p.dpid >>> 0, team: p.team });
        }
        return {
            rules: this.game.rules, origin, local: network.m_dpid >>> 0, host: 1, receiverHost: !!network.IsHost(),
            started: this.started, reliable, trusted, players,
            known: (id) => this.session.knows(id) || this.leaving.has(id),
            liveLift: (i) => {
                const d = this.game.decor();
                if (!d || i < 0 || i >= 200) return false;
                const o = d.m_moveObject[i];
                return o.type !== 0 && (o.posStart.x !== o.posEnd.x || o.posStart.y !== o.posEnd.y);
            },
        };
    }

    reject(reason, bytes = null, origin = 0) {
        const n = (this.rejected.get(reason) || 0) + 1;
        this.rejected.set(reason, n);
        if (n === 1) {
            const hex = bytes ? Array.from(bytes.subarray(0, 40), (x) => x.toString(16).padStart(2, '0')).join(' ') : '';
            this.note(`rejected ${reason}` + (bytes ? ` (origin ${origin}, ${bytes.length} bytes: ${hex})` : ''));
        }
    }

    send(network, bytes, reliable) {
        if (!this.session || !this.session.active || bytes.length > 200) return false;
        const b = bytes.slice();
        const c = this.context(network, network.m_dpid >>> 0, reliable);
        if (b.length === 28 && b[1] === 2) c.receiverHost = true;
        const reason = Validate(b, b.length, c);
        if (reason) { this.reject(reason, b, network.m_dpid >>> 0); return false; }
        Canonicalise(b, b.length);
        if (!this.session.send(b, reliable)) return false;
        if (b.length === 2 && b[1] === 7) {
            this.started = true;
            this.session.start();
            this.note('START');
        }
        if ((b.length === 12 && b[1] === 3) || (b.length === 4 && (b[1] === 8 || b[1] === 9))) this.departed.add(network.m_dpid >>> 0);
        return true;
    }

    pump(network) {
        if (!this.session) return;
        let m;
        while ((m = this.session.receive()) !== null) {
            const kind = Classify(m.bytes, m.bytes.length);
            if (!kind) { this.reject('type/length'); continue; }
            const queue = kind === 'lobby' ? this.lobby : this.gameplay;
            if (kind === 'lobby' && this.options.debug) this.note(`lobby message ${m.bytes[1]} from ${m.origin}`);
            if (queue.length >= 1024) { this.note('adapter receive queue exceeded'); this.session.close(); break; }
            queue.push(m);
        }
        let d;
        while ((d = this.session.departed()) !== null) {
            if (d.hostLost) {
                this.note('host disconnected; host migration unsupported');
                if (!this.started) {
                    const bytes = new Uint8Array(12);
                    bytes[0] = 12; bytes[1] = 3; bytes[4] = 1; bytes[8] = 1;
                    this.lobby.push({ origin: 1, sequence: 0, reliable: true, bytes });
                    this.leaving.add(1);
                } else {
                    for (const p of network.m_players) {
                        if (!p.bIsPresent || p.dpid === network.m_dpid || this.departed.has(p.dpid >>> 0)) continue;
                        this.leaving.add(p.dpid >>> 0);
                        this.gameplay.push({ origin: p.dpid >>> 0, sequence: 0, reliable: true, bytes: new Uint8Array([4, 8, 0, 0]) });
                    }
                }
            } else if (!this.departed.has(d.member)) {
                let bytes;
                if (this.started) bytes = new Uint8Array([4, 8, 0, 0]);
                else {
                    bytes = new Uint8Array(12);
                    bytes[0] = 12; bytes[1] = 3;
                    for (let i = 0; i < 4; i++) bytes[4 + i] = (d.member >>> (8 * i)) & 0xff;
                }
                this.leaving.add(d.member);
                (this.started ? this.gameplay : this.lobby).push({ origin: d.member, sequence: 0, reliable: true, bytes });
            }
        }
    }

    receive(network, maxSize) {
        if ((maxSize !== 200 && maxSize !== 60) || !this.session) return null;
        this.pump(network);
        const queue = maxSize === 200 ? this.lobby : this.gameplay;
        while (queue.length) {
            const m = queue.shift();
            const trusted = m.sequence === 0;
            const reason = Validate(m.bytes, m.bytes.length, this.context(network, m.origin, m.reliable, trusted));
            if (reason) { this.reject(reason, m.bytes, m.origin); continue; }
            let player = -1;
            for (let i = 0; i < 4; i++) {
                if (network.m_players[i].bIsPresent && (network.m_players[i].dpid >>> 0) === m.origin) player = i;
            }
            if (m.bytes[1] === 7 && maxSize === 200) {
                this.started = true;
                this.session.start();
            }
            if ((m.bytes[1] === 3 && maxSize === 200) || (maxSize === 60 && (m.bytes[1] === 8 || m.bytes[1] === 9))) {
                this.departed.add(m.origin);
                this.leaving.delete(m.origin);
            }
            if (maxSize === 200 && this.options.debug) this.note(`lobby message ${m.bytes[1]} from ${m.origin} to the game`);
            return { bytes: m.bytes, player: player >>> 0 };
        }
        return null;
    }

    close(network) {
        if (this.session) this.session.close();
        this.resetGame();
    }

    /** Each tick: the envelope's tick, and the session's messages read. */
    tick(frame, network) {
        if (!this.session) return;
        this.session.tick = frame >>> 0;
        if (network) this.pump(network);
    }
}
