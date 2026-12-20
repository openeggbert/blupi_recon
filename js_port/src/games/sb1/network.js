// CNetwork: the historical DirectPlay interface (src/network.h) over the JS port's network layer.
//
// The public contract stays the original's: providers, sessions, players (NetPlayer, 32 bytes,
// carried four at a time in the lobby message), Send/Receive of the historical byte layouts.
// The transport is a pluggable backend (src/net/): without one, the game has no providers, as the
// original had none without DirectPlay's service providers.

import { defineStruct } from '../../core/struct.js';
// @imports-begin
import {
    MAXNETPLAYER,
} from './generated/constants.js';
// @imports-end

export const NetPlayer = defineStruct('NetPlayer', [
    ['bIsPresent', 'i8'], ['ready', 'i8'], ['unk_2', 'i8'], ['unk_3', 'i8'],
    ['dpid', 'u32'], ['team', 'i16'], ['nameBytes', 'u8', 22],
]);

Object.defineProperty(NetPlayer.prototype, 'name', {
    get() {
        let s = '';
        for (let i = 0; i < 22 && this.nameBytes[i] !== 0; i++) s += String.fromCharCode(this.nameBytes[i]);
        return s;
    },
});

/** strncpy(name, s, n) into the 22-byte name (n defaults to the whole field). */
NetPlayer.prototype.setName = function (s, n = 22) {
    const b = this.nameBytes;
    for (let i = 0; i < n && i < 22; i++) b[i] = i < s.length ? s.charCodeAt(i) & 0xff : 0;
};

export class CNetwork {
    constructor(backend = null) {
        this.backend = backend;   // src/net/cnetwork_backend.js, or null (no providers)
        this.m_bHost = 0;
        this.m_dpid = 0;
        this.m_players = NetPlayer.array(MAXNETPLAYER);
        this.providers = [];
        this.sessions = [];
    }

    /** The four players' bytes (the lobby message's payload). */
    playersBytes() { return this.m_players.bytes(); }
    playersSize() { return this.m_players.bytes().length; }
    setPlayersBytes(bytes) { this.m_players.bytes().set(bytes.subarray(0, this.playersSize())); }

    EnumProviders() {
        this.providers = this.backend ? this.backend.providers() : [];
        return 1;
    }
    GetNbProviders() { return this.providers.length; }
    GetProviderName(index) { return index >= 0 && index < this.providers.length ? this.providers[index] : ''; }
    CreateProvider(index) { return this.backend ? (this.backend.createProvider(this, index) ? 1 : 0) : 0; }
    FreeProviderList() { this.providers = []; }

    EnumSessions() {
        if (!this.backend) return 0;
        const list = this.backend.enumSessions(this);
        if (list === null) return 0;
        this.sessions = list;
        return 1;
    }
    GetNbSessions() { return this.sessions.length; }
    GetSessionName(index) { return index >= 0 && index < this.sessions.length ? this.sessions[index] : ''; }
    JoinSession(index, pPlayerName) { return this.backend ? (this.backend.joinSession(this, index, pPlayerName) ? 1 : 0) : 0; }
    FreeSessionList() { this.sessions = []; }
    CreateSession(pSessionName, pPlayerName) {
        return this.backend ? (this.backend.createSession(this, pSessionName, pPlayerName) ? 1 : 0) : 0;
    }

    /** Send(lpData, dwDataSize, dwFlags): lpData is a Uint8Array of at least dwDataSize bytes. */
    Send(lpData, dwDataSize, dwFlags) {
        if (!this.backend) return 0;
        return this.backend.send(this, lpData.subarray(0, dwDataSize), dwFlags !== 0) ? 1 : 0;
    }

    /** Receive(pDest, dwDataSize, lpdwPlayer): fills pDest (Uint8Array); lpdwPlayer is a box {v}. */
    Receive(pDest, dwDataSize, lpdwPlayer) {
        if (!this.backend) return 0;
        const m = this.backend.receive(this, dwDataSize);
        if (m === null) return 0;
        pDest.fill(0, 0, dwDataSize);
        pDest.set(m.bytes.subarray(0, Math.min(m.bytes.length, dwDataSize)));
        lpdwPlayer.v = m.player;
        return 1;
    }

    Close() {
        if (this.backend) this.backend.close(this);
        this.m_bHost = 0;
        return 1;
    }

    FreeUnknownList() {}
    IsHost() { return this.m_bHost; }
}
