// The games' wire vocabulary, decoded before any historical buffer is filled: the SDL3 port's
// validator (port/common/net/game_protocol.cpp), so that the JS port accepts and refuses exactly
// what the native clients do. SB2 inherited SB1's messages and layouts; what differs is a table of
// rules (object types, sounds, icons, maps) and the protocol id.

/** The session envelope's version (also in the server's compatibility identity). */
export const Version = 2;

const u32 = (p, at) => (p[at] | (p[at + 1] << 8) | (p[at + 2] << 16) | (p[at + 3] << 24)) >>> 0;
const s16 = (p, at) => (((p[at] | (p[at + 1] << 8)) << 16) >> 16);
const s8 = (v) => (v << 24) >> 24;

export const U32 = u32;
export const S16 = s16;

function sb1Transient(t) { return (t >= 8 && t <= 11) || t === 14 || t === 15 || t === 27 || t === 35 || t === 36; }
function sb1StartType(t, speed) {
    switch (t) {
        case 8: case 9: case 10: case 11: case 13: case 14: case 19: case 24:
        case 28: case 35: case 37: case 200: case 201: case 202: case 203: return speed === 0;
        case 23: return speed === 55 || speed === 5 || speed === -5;
        case 34: case 38: return speed === 55;
        case 36: return speed === 20 || speed === -20;
        default: return false;
    }
}
function sb1DeleteType(t) {
    return [2, 3, 4, 5, 6, 7, 13, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 34, 37, 38,
        200, 201, 202, 203].includes(t);
}
function sb2Transient(t) {
    return [8, 9, 10, 11, 90, 91, 92, 93, 94, 95, 98, 99, 100, 53, 14, 15, 27, 57, 39, 35, 41, 42, 36].includes(t);
}
function sb2StartType(t, speed) {
    switch (t) {
        case 93: return [0, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8].includes(speed);
        case 8: case 9: case 10: case 11: case 90: case 91: case 92:
        case 13: case 46: case 19: case 28: case 24: case 56:
        case 200: case 201: case 202: case 203:
        case 53: case 52: case 14: case 35: case 37:
        case 98: case 99: case 100: return speed === 0;
        case 23: return speed === 55 || speed === 5 || speed === -5;
        case 38: case 34: return speed === 55;
        case 36: return speed === 20 || speed === -20 || speed === 58 || speed === -58;
        default: return false;
    }
}
function sb2DeleteType(t) { return t >= 1 && t <= 203; }

export const SB1 = { game: 'sb1', protocol: 0x53423155, worldBase: 100, maps: 10, tiles: 246, elementIcons: 187,
    blupiIcons: 291, lastSound: 65, transient: sb1Transient, startType: sb1StartType, deleteType: sb1DeleteType };
export const SB2 = { game: 'sb2', protocol: 0x53423255, worldBase: 200, maps: 12, tiles: 441, elementIcons: 289,
    blupiIcons: 336, lastSound: 92, transient: sb2Transient, startType: sb2StartType, deleteType: sb2DeleteType };

/** 'lobby', 'gameplay' or null. */
export function Classify(p, n) {
    if (!p || n < 2) return null;
    switch (p[1]) {
        case 1: if (n === 2) return 'lobby'; if (n >= 20 && n <= 60 && (n - 20) % 8 === 0) return 'gameplay'; break;
        case 2: if (n === 28) return 'lobby'; break;
        case 3: case 5: case 6: if (n === 12) return 'lobby'; break;
        case 4: if (n === 132) return 'lobby'; break;
        case 7: if (n === 2) return 'lobby'; break;
        case 11: if (n === 108) return 'lobby'; break;
        case 8: case 9: case 10: if (n === 4) return 'gameplay'; break;
        case 12: if (n === 3) return 'gameplay'; break;
        default: break;
    }
    return null;
}

function text(p, at, n) {
    for (let i = 0; i < n; i++) {
        const c = p[at + i];
        if (!c) return true;
        if (c < 32 || c === 127) return false;
    }
    return false;
}

function position(x, y) { return x >= -128 && x < 6528 && y >= -128 && y < 7528; }

function event(p, at, c) {
    const r = c.rules;
    const x = s16(p, at + 2), y = s16(p, at + 4), v = s16(p, at + 6), speed = s8(p[at + 1]);
    switch (p[at]) {
        case 20: case 21:
            if (!(p[at] === 20 ? r.startType(v, speed) : r.deleteType(v))) return 'object-type/speed';
            if (!position(x, y)) return 'object-position';
            if (!r.transient(v) && !c.reliable) return 'object-reliability';
            return null;
        case 30:
            if (x < 0 || x >= 6400 || y < 0 || y >= 6400 || v < -1 || v >= r.tiles) return 'decor-range';
            return c.reliable ? null : 'decor-reliability';
        case 40:
            if (!position(x, y)) return 'sound-position';
            return v >= 0 && v <= r.lastSound ? null : 'sound-id';
        case 41: return v >= 0 && v <= r.lastSound ? null : 'sound-id';
        case 50: case 51:
            if (c.origin !== c.host || v < 0 || v >= 200 || !c.liveLift || !c.liveLift(v)) return 'lift-index/type/owner';
            return null;
        case 60: return v >= 0 && v < 4 && c.reliable ? null : 'cloud-rank/reliability';
        default: return 'embedded-type';
    }
}

/**
 * Validates a payload (Uint8Array) in a context {rules, origin, local, host (1), receiverHost,
 * started, reliable, trusted, players: [{present, ready, id, team}], known(id), liveLift(i)}.
 * Returns a stable rejection reason, or null.
 */
export function Validate(p, n, c) {
    const kind = Classify(p, n);
    if (!kind) return 'type/length';
    if (!c.rules) return 'rules';
    const host = c.host ?? 1;
    const move = kind === 'gameplay' && p[1] === 1;
    if (p[0] !== (move ? 60 : n)) return 'size';
    if (!c.origin || (!c.trusted && (!c.known || !c.known(c.origin)))) return 'origin';
    let slot = -1, count = 0, ready = true;
    for (let i = 0; i < 4; i++) {
        if (c.players[i].present) {
            ++count;
            ready = ready && c.players[i].ready;
            if (c.players[i].id === c.origin) slot = i;
        }
    }
    if (kind === 'lobby') {
        if (c.started && p[1] !== 1 && p[1] !== 3) return 'lobby-after-start';
        if (!c.reliable) return 'lobby-reliability';
        switch (p[1]) {
            case 1: return c.trusted && c.origin === host ? null : 'close-is-internal';
            case 2:
                if (c.origin === host || u32(p, 4) !== c.origin) return 'join-owner';
                if (c.receiverHost && (slot !== -1 || count >= 4)) return 'join-duplicate/full';
                return text(p, 8, 20) ? null : 'join-name';
            case 4: {
                if (c.origin !== host || s16(p, 2) < 1 || s16(p, 2) > c.rules.maps) return 'lobby-owner/map';
                const ids = [0, 0, 0, 0];
                let own = 0, hosts = 0;
                for (let i = 0; i < 4; i++) {
                    const e = 4 + 32 * i;
                    if (p[e] > 1 || p[e + 1] > 1) return 'lobby-flags';
                    if (!p[e]) continue;
                    if (s16(p, e + 8) < 0 || s16(p, e + 8) > 3 || !text(p, e + 10, 22)) return 'lobby-team/name';
                    ids[i] = u32(p, e + 4);
                    if (!ids[i] || !c.known || !c.known(ids[i])) return 'lobby-member';
                    for (let j = 0; j < i; j++) if (ids[i] === ids[j]) return 'lobby-duplicate';
                    own += ids[i] === c.local ? 1 : 0;
                    hosts += ids[i] === host ? 1 : 0;
                }
                return own === 1 && hosts === 1 ? null : 'lobby-local/host';
            }
            case 7:
                if (c.origin !== host || slot < 0 || count < 2 || !ready) return 'start-owner/readiness';
                return null;
            default:
                if (slot < 0 || u32(p, 4) !== c.origin) return 'lobby-owned-dpid';
                if (p[1] === 3) return p[8] <= 1 && Boolean(p[8]) === (c.origin === host) ? null : 'leave-host';
                if (p[1] === 5) return !c.players[slot].ready && s16(p, 8) >= 0 && s16(p, 8) < 4 ? null : 'team-range/ready';
                if (p[1] === 6) return p[8] <= 1 ? null : 'ready-range';
                return text(p, 8, 100) ? null : 'chat-text';
        }
    }
    if (slot < 0) return 'gameplay-member';
    if (!move) {
        if (!c.reliable) return 'gameplay-reliability';
        if (p[1] === 12) return p[2] <= 1 ? null : 'pause-bool';
        if (p[1] === 10) return s16(p, 2) >= 0 && s16(p, 2) <= 10 ? null : 'lives';
        return s16(p, 2) === 0 ? null : 'bare-data';
    }
    if (p[19] > 5 || n !== 20 + 8 * p[19]) return 'move-count/length';
    if (u32(p, 4) > 32767 || (s16(p, 2) & ~63) || p[18] > 1 || (p[18] && !c.reliable)) return 'move-time/keys/flag';
    if (!position(s16(p, 8), s16(p, 10)) || s16(p, 14) < 0 || s16(p, 14) > 4) return 'pose-range';
    const channel = p[16], icon = s16(p, 12);
    if (channel !== 2 && channel !== 10 && channel !== 11 && channel !== 12 && channel !== 13) return 'pose-channel';
    if (icon < -1 || icon >= (channel === 10 ? c.rules.elementIcons : c.rules.blupiIcons)) return 'pose-icon';
    if (s8(p[17]) >= 0 && (!c.liveLift || !c.liveLift(p[17]))) return 'pose-transport';
    for (let i = 0; i < p[19]; i++) {
        const error = event(p, 20 + 8 * i, c);
        if (error) return error;
    }
    return null;
}

/** Zeroes historically unused bytes (never meaningful fields), as the native clients do. */
export function Canonicalise(p, n) {
    const kind = Classify(p, n);
    if (kind === 'lobby') {
        if ([2, 3, 5, 6, 11].includes(p[1])) { p[2] = 0; p[3] = 0; }
        if (p[1] === 3 || p[1] === 6) { p[9] = 0; p[10] = 0; p[11] = 0; }
        if (p[1] === 5) { p[10] = 0; p[11] = 0; }
        if (p[1] === 4) {
            for (let i = 0; i < 4; i++) {
                const e = 4 + 32 * i;
                if (!p[e]) p.fill(0, e, e + 32);
                else {
                    p[e + 2] = 0;
                    p[e + 3] = 0;
                    const end = p.subarray(e + 10, e + 32).indexOf(0);
                    if (end >= 0) p.fill(0, e + 10 + end, e + 32);
                }
            }
        }
        if (p[1] === 2 || p[1] === 11) {
            const end = p.subarray(8, n).indexOf(0);
            if (end >= 0) p.fill(0, 8 + end, n);
        }
    } else if (kind === 'gameplay' && p[1] === 1) {
        for (let i = 0; i < p[19] && i < 5 && 28 + 8 * i <= n; i++) {
            const e = 20 + 8 * i;
            if (p[e] !== 20) p[e + 1] = 0;
        }
    }
}
