// Client of the Free Direct server (free-direct-server; protocol: ../free-direct/docs/
// directplay-relay-protocol.md), the JS counterpart of the SDL3 port's port/common/net/relay.cpp:
// one WebSocket to the server, a room (a secret ID) and the sessions in it. The session layer
// (session.js) carries its own envelope as the payload of the relay's Data messages; the server never
// interprets it. When the server offers WebRTC datagrams (Welcome flag bit 2), a data channel,
// unordered and without retransmissions, carries the messages that need not arrive; everything else,
// and everything when the channel does not open within 10 s, stays on the WebSocket.
//
// The browser cannot block: requests return promises; the game's synchronous calls read state these
// promises prepared (relay_backend.js).

const MAGIC = 0x4c524446;            // "FDRL"
const VERSION = 1;
const T = {
    Hello: 0x01, CreateRoom: 0x02, JoinRoom: 0x03, ListSessions: 0x04, HostSession: 0x05, CloseSession: 0x06,
    JoinSession: 0x07, LeaveSession: 0x08, Admit: 0x09, Refuse: 0x0a, Data: 0x0b, RtcOffer: 0x0c,
    Welcome: 0x81, Error: 0x82, RoomCreated: 0x83, RoomJoined: 0x84, SessionList: 0x85, SessionHosted: 0x86,
    SessionJoined: 0x87, PeerJoined: 0x88, PeerLeft: 0x89, SessionEnded: 0x8a, Deliver: 0x8b, RtcAnswer: 0x8c,
};
const DATAGRAM_MAGIC = 0x55524446;   // "FDRU"
const D = { Bind: 0x01, Data: 0x02, BindAck: 0x81, Deliver: 0x82 };
const MAX_DATAGRAM = 1200;
const WEBRTC_TIMEOUT_MS = 10000;
// The application GUID the SDL3 port's sessions carry (the server does not interpret it).
const APPLICATION = new Uint8Array([0x42, 0x4c, 0x55, 0x50, 0x49, 0x2d, 0x53, 0x44, 0x4c, 0x33, 0x2d, 0x50, 0x4f, 0x52, 0x54, 0x01]);
export const RELAY_PORT = 51325;

class Writer {
    constructor(type) { this.b = [type]; }
    u8(v) { this.b.push(v & 0xff); return this; }
    u16(v) { this.b.push(v & 0xff, (v >>> 8) & 0xff); return this; }
    u32(v) { for (let i = 0; i < 4; i++) this.b.push((v >>> (8 * i)) & 0xff); return this; }
    str(s) {
        const bytes = new TextEncoder().encode(s);
        this.u16(bytes.length);
        for (const x of bytes) this.b.push(x);
        return this;
    }
    bytes(u8) { for (const x of u8) this.b.push(x); return this; }
    done() { return new Uint8Array(this.b); }
}

class Reader {
    constructor(m) { this.b = m; this.at = 1; this.ok = true; }
    need(n) { if (this.at + n > this.b.length) this.ok = false; return this.ok; }
    u8() { return this.need(1) ? this.b[this.at++] : 0; }
    u16() { if (!this.need(2)) return 0; const v = this.b[this.at] | (this.b[this.at + 1] << 8); this.at += 2; return v; }
    u32() {
        if (!this.need(4)) return 0;
        const b = this.b, a = this.at;
        this.at += 4;
        return (b[a] | (b[a + 1] << 8) | (b[a + 2] << 16) | (b[a + 3] << 24)) >>> 0;
    }
    str() {
        const n = this.u16();
        if (!this.need(n)) return '';
        const s = new TextDecoder().decode(this.b.subarray(this.at, this.at + n));
        this.at += n;
        return s;
    }
    guid() {
        if (!this.need(16)) return new Uint8Array(16);
        const g = this.b.slice(this.at, this.at + 16);
        this.at += 16;
        return g;
    }
}

/** A typed server address as a ws:// or wss:// URL (the SDL3 port's ServerUrl), or null. */
export function serverUrl(typed, securePage) {
    const text = String(typed || '').trim();
    if (!text) return null;
    let scheme, rest, explicit = true;
    if (text.startsWith('ws://')) { scheme = 'ws'; rest = text.slice(5); }
    else if (text.startsWith('wss://')) { scheme = 'wss'; rest = text.slice(6); }
    else if (text.includes('://')) return null;
    else { scheme = securePage ? 'wss' : 'ws'; rest = text; explicit = false; }
    const slash = rest.indexOf('/');
    const hostPort = slash < 0 ? rest : rest.slice(0, slash);
    const path = slash < 0 ? '/' : rest.slice(slash);
    if (/[\s#]/.test(path)) return null;
    const colon = hostPort.lastIndexOf(':');
    const host = colon < 0 ? hostPort : hostPort.slice(0, colon);
    let port = scheme === 'wss' ? 443 : explicit ? 80 : RELAY_PORT;
    if (colon >= 0) {
        const digits = hostPort.slice(colon + 1);
        if (!/^\d{1,5}$/.test(digits)) return null;
        port = parseInt(digits, 10);
        if (port === 0 || port > 65535) return null;
    }
    if (!host || host.length > 253 || !/^[A-Za-z0-9.\-[\]]+$/.test(host)) return null;
    const defaultPort = scheme === 'wss' ? 443 : 80;
    return `${scheme}://${host}${port === defaultPort ? '' : ':' + port}${path}`;
}

const ROOM_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A typed room ID, read as the server reads it (case, spaces, dashes, O/0, I/L/1), or null. */
export function roomId(typed) {
    let out = '';
    for (const ch of String(typed || '')) {
        let c = ch.toUpperCase();
        if (c === ' ' || c === '-' || c === '\t') continue;
        if (c === 'O') c = '0';
        if (c === 'I' || c === 'L') c = '1';
        if (!ROOM_ALPHABET.includes(c)) return null;
        out += c;
    }
    return out.length === 20 ? out : null;
}

/** Groups of five joined by dashes, as the server writes room IDs. */
export function roomIdText(id) { return id.replace(/(.{5})(?=.)/g, '$1-'); }

/** A pasted invitation: a page link with ?server= and ?room=, a room ID, or a sentence with one. */
export function invite(textIn) {
    const t = String(textIn || '');
    const link = (name) => {
        const m = t.match(new RegExp('[?&]' + name + '=([^&#\\s]*)'));
        if (!m) return '';
        try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return m[1]; }
    };
    const ls = link('server'), lr = link('room');
    if (ls || lr) {
        const id = roomId(lr);
        return { server: ls.replace(/\s/g, ''), room: id ? roomIdText(id) : '' };
    }
    const id = roomId(t.trim());
    if (id) return { server: '', room: roomIdText(id) };
    for (const word of t.split(/[^A-Za-z0-9-]+/)) {
        if (word.length === 23 && word[5] === '-' && word[11] === '-' && word[17] === '-') {
            const w = roomId(word);
            if (w) return { server: '', room: roomIdText(w) };
        }
    }
    return null;
}

export class RelayClient {
    constructor(log = () => {}) {
        this.log = log;
        this.ws = null;
        this.connected = false;
        this.connection = 0;
        this.url = '';
        this.room = '';
        this.error = '';
        this.events = [];
        this.waiters = [];        // {type, resolve, reject, timer}
        this.nextRequest = 1;
        this.rtc = null;          // {pc, dc, token, bound, sent, received}
        this.onEvent = null;      // called when events arrive (wakes the session layer)
    }

    send(bytes) {
        if (!this.ws || this.ws.readyState !== 1) return false;
        try { this.ws.send(bytes); return true; } catch (e) { return false; }
    }

    /** Opens the WebSocket and says Hello; resolves when Welcome came. compat: the room's identity. */
    connect(url, password, compat, client = 'blupi-js') {
        this.disconnect();
        this.error = '';
        this.url = url;
        return new Promise((resolve, reject) => {
            let ws;
            try { ws = new WebSocket(url); } catch (e) { reject(new Error('cannot reach the server')); return; }
            ws.binaryType = 'arraybuffer';
            this.ws = ws;
            const timer = setTimeout(() => { ws.close(); reject(new Error('cannot reach the server')); }, 10000);
            ws.onerror = () => { this.error = 'the connection to the server broke'; };
            ws.onclose = () => {
                clearTimeout(timer);
                const was = this.connected;
                this.connected = false;
                for (const w of this.waiters.splice(0)) { clearTimeout(w.timer); w.reject(new Error(this.error || 'the connection to the server broke')); }
                if (was) {
                    this.events.push({ kind: 'SessionEnded', reason: 2 });
                    if (this.onEvent) this.onEvent();
                }
                reject(new Error(this.error || 'cannot reach the server'));
            };
            ws.onmessage = (e) => {
                if (typeof e.data === 'string') return;   // text messages close the connection on the server side
                this.handle(new Uint8Array(e.data));
            };
            ws.onopen = () => {
                clearTimeout(timer);
                this.request(new Writer(T.Hello).u32(MAGIC).u16(VERSION).str(compat).str(password || '').str(client).done(), T.Welcome)
                    .then((reply) => {
                        const r = new Reader(reply);
                        r.u16();
                        this.connection = r.u32();
                        const flags = r.u8();
                        if (!r.ok) throw new Error("the server's answer is not understood");
                        this.connected = true;
                        if (flags & 0x06) {
                            const port = r.u16();
                            const token = new Uint8Array(16);
                            for (let i = 0; i < 16; i++) token[i] = r.u8();
                            if (r.ok && (flags & 0x04)) this.startWebRtc(token);
                            else if (flags & 0x02) this.log('server datagrams over UDP: not in a browser; everything over the WebSocket');
                            void port;
                        }
                        resolve();
                    })
                    .catch((err) => { ws.close(); reject(err); });
            };
        });
    }

    /** Sends a request and resolves with the answer of the given type (an Error rejects). */
    request(message, answerType, ms = 8000) {
        return new Promise((resolve, reject) => {
            if (!this.send(message)) { reject(new Error('not connected to the server')); return; }
            const w = { type: answerType, resolve, reject, timer: 0 };
            w.timer = setTimeout(() => {
                this.waiters.splice(this.waiters.indexOf(w), 1);
                reject(new Error('the server does not answer'));
            }, ms);
            this.waiters.push(w);
        });
    }

    handle(m) {
        if (!m.length) return;
        const type = m[0];
        const r = new Reader(m);
        const waiter = this.waiters.find((w) => w.type === type);
        if (waiter && type !== T.Deliver) {
            this.waiters.splice(this.waiters.indexOf(waiter), 1);
            clearTimeout(waiter.timer);
            waiter.resolve(m);
            return;
        }
        switch (type) {
            case T.PeerJoined: this.events.push({ kind: 'PeerJoined', connection: r.u32() }); break;
            case T.PeerLeft: this.events.push({ kind: 'PeerLeft', connection: r.u32() }); break;
            case T.SessionEnded: this.events.push({ kind: 'SessionEnded', reason: r.u8() }); break;
            case T.Deliver: {
                const connection = r.u32();
                if (r.ok) this.events.push({ kind: 'Deliver', connection, payload: m.slice(5) });
                break;
            }
            case T.RtcAnswer:
                if (this.rtc && this.rtc.pc) {
                    const sdp = new TextDecoder().decode(m.subarray(1));
                    this.rtc.pc.setRemoteDescription({ type: 'answer', sdp }).catch(() => { this.rtc.failed = true; });
                }
                break;
            case T.Error: {
                const request = r.u8();
                r.u16();
                const text = r.str() || 'the server refused the request';
                this.error = text;
                // The answer to a pending request of that type.
                const answers = { [T.Hello]: T.Welcome, [T.CreateRoom]: T.RoomCreated, [T.JoinRoom]: T.RoomJoined,
                    [T.ListSessions]: T.SessionList, [T.HostSession]: T.SessionHosted, [T.JoinSession]: T.SessionJoined,
                    [T.RtcOffer]: T.RtcAnswer };
                const w = this.waiters.find((x) => x.type === answers[request]);
                if (w) {
                    this.waiters.splice(this.waiters.indexOf(w), 1);
                    clearTimeout(w.timer);
                    w.reject(new Error(text));
                }
                break;
            }
            default: break;   // a late answer to an earlier request
        }
        if (this.events.length && this.onEvent) this.onEvent();
    }

    async createRoom() {
        const reply = await this.request(new Writer(T.CreateRoom).done(), T.RoomCreated);
        const r = new Reader(reply);
        this.room = r.str();
        if (!r.ok || !this.room) throw new Error("the server's answer is not understood");
        return this.room;
    }

    async joinRoom(id) {
        const reply = await this.request(new Writer(T.JoinRoom).str(id).done(), T.RoomJoined);
        const r = new Reader(reply);
        this.room = r.str();
        return this.room;
    }

    async listSessions() {
        const request = this.nextRequest++;
        for (let tries = 0; tries < 4; tries++) {
            const reply = await this.request(new Writer(T.ListSessions).u32(request).done(), T.SessionList);
            const r = new Reader(reply);
            if (r.u32() !== request) continue;
            const count = r.u16();
            const out = [];
            for (let i = 0; i < count && r.ok; i++) {
                const instance = r.guid();
                r.guid();
                const maxPlayers = r.u32(), players = r.u32(), name = r.str();
                if (r.ok) out.push({ instance, maxPlayers, players, name });
            }
            if (!r.ok) throw new Error("the server's session list is not understood");
            return out;
        }
        throw new Error('the server does not answer');
    }

    async hostSession(info) {
        await this.request(new Writer(T.HostSession).bytes(info.instance).bytes(APPLICATION)
            .u32(info.maxPlayers).u32(1).str(info.name).done(), T.SessionHosted);
    }

    async joinSession(instance) {
        const reply = await this.request(new Writer(T.JoinSession).bytes(instance).done(), T.SessionJoined);
        const r = new Reader(reply);
        return r.u32();
    }

    closeSession() { if (this.connected) this.send(new Writer(T.CloseSession).done()); }
    leaveSession() { if (this.connected) this.send(new Writer(T.LeaveSession).done()); }
    admit(member) { if (this.connected) this.send(new Writer(T.Admit).u32(member).done()); }
    refuse(member) { if (this.connected) this.send(new Writer(T.Refuse).u32(member).done()); }

    /** Routes: 0 to the host, 1 to one member, 2 to all others; unreliable messages may go as datagrams. */
    data(route, target, payload, reliable = true) {
        if (!this.connected) return false;
        if (!reliable && this.datagramsOn() && 4 + 16 + 1 + 1 + 4 + payload.length <= MAX_DATAGRAM) {
            const d = this.datagramHeader(D.Data);
            const out = new Uint8Array(d.length + 5 + payload.length);
            out.set(d, 0);
            out[d.length] = route;
            for (let i = 0; i < 4; i++) out[d.length + 1 + i] = (target >>> (8 * i)) & 0xff;
            out.set(payload, d.length + 5);
            try {
                this.rtc.dc.send(out);
                this.rtc.sent++;
                return true;
            } catch (e) { /* the WebSocket below */ }
        }
        return this.send(new Writer(T.Data).u8(route).u32(target).bytes(payload).done());
    }

    datagramsOn() { return !!(this.rtc && this.rtc.bound && this.rtc.dc && this.rtc.dc.readyState === 'open'); }

    datagramHeader(type) {
        const b = new Uint8Array(21);
        for (let i = 0; i < 4; i++) b[i] = (DATAGRAM_MAGIC >>> (8 * i)) & 0xff;
        b.set(this.rtc.token, 4);
        b[20] = type;
        return b;
    }

    /** WebRTC datagrams: one data channel, unordered, no retransmissions; no STUN or TURN server. */
    startWebRtc(token) {
        if (typeof RTCPeerConnection === 'undefined') return;
        const rtc = { pc: null, dc: null, token, bound: false, failed: false, sent: 0, received: 0 };
        this.rtc = rtc;
        try {
            rtc.pc = new RTCPeerConnection({ iceServers: [] });
            rtc.dc = rtc.pc.createDataChannel('datagrams', { ordered: false, maxRetransmits: 0 });
            rtc.dc.binaryType = 'arraybuffer';
            rtc.dc.onmessage = (e) => this.datagram(new Uint8Array(e.data));
            let offered = false;
            const offer = () => {
                if (offered || rtc.pc.iceGatheringState !== 'complete') return;
                offered = true;
                const sdp = new TextEncoder().encode(rtc.pc.localDescription.sdp);
                this.send(new Writer(T.RtcOffer).bytes(sdp).done());
            };
            rtc.pc.onicegatheringstatechange = offer;
            rtc.pc.onicecandidate = (e) => { if (!e.candidate) offer(); };
            rtc.pc.createOffer().then((o) => rtc.pc.setLocalDescription(o)).then(offer).catch(() => { rtc.failed = true; });
            setTimeout(() => {
                if (this.rtc === rtc && !rtc.bound) {
                    this.log('server datagrams off: no answer; everything over the WebSocket');
                    this.stopWebRtc();
                }
            }, WEBRTC_TIMEOUT_MS);
        } catch (e) {
            this.stopWebRtc();
        }
    }

    datagram(b) {
        if (b.length < 5 || b.length > MAX_DATAGRAM) return;
        const magic = (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0;
        if (magic !== DATAGRAM_MAGIC) return;
        if (b[4] === D.BindAck && this.rtc && !this.rtc.bound) {
            this.rtc.bound = true;
            this.log('server datagrams on (WebRTC)');
        } else if (b[4] === D.Deliver && b.length >= 9) {
            const connection = (b[5] | (b[6] << 8) | (b[7] << 16) | (b[8] << 24)) >>> 0;
            if (this.rtc) this.rtc.received++;
            this.events.push({ kind: 'Deliver', connection, payload: b.slice(9) });
            if (this.onEvent) this.onEvent();
        }
    }

    stopWebRtc() {
        if (!this.rtc) return;
        try { this.rtc.pc && this.rtc.pc.close(); } catch (e) { /* closed */ }
        this.rtc = null;
    }

    next() { return this.events.length ? this.events.shift() : null; }
    dropEvents() { this.events = []; }

    disconnect() {
        this.stopWebRtc();
        if (this.ws) {
            const ws = this.ws;
            this.ws = null;
            ws.onclose = null;
            try { ws.close(); } catch (e) { /* closed */ }
        }
        this.connected = false;
        this.connection = 0;
        this.room = '';
        for (const w of this.waiters.splice(0)) { clearTimeout(w.timer); w.reject(new Error('disconnected')); }
    }
}
