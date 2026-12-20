// Speedy Blupi 2's state hash (port/games/sb2/game/state_hash.cpp, derived from SB1's). The simulation
// state hash of the SDL3 port's traces (port/games/sb1/game/state_hash.cpp), so the
// JS port's traces compare with the port's golden traces (port/tests/golden/*.trace).
//
// Every hashed member is serialised with its C type and in the port's order: the MS rand state,
// CDecor's values, texts and gauges, CEvent's values, texts and buttons. A value is hashed as its
// bytes followed by its size (size_t, 8 bytes); a text as its bytes up to the NUL followed by that
// length. FNV-1a 64 throughout.

import { Fnv64, FNV_PORT } from '../../core/fnv.js';
import { randState } from '../../core/rand.js';
import { G } from './globals.js';
// @imports-begin
import {
    MAXCELX, MAXCELY, MAXNETMESSAGE, PK_OBJECTSTART,
} from './generated/constants.js';
// @imports-end

class Bytes {
    constructor() { this.buf = new Uint8Array(65536); this.n = 0; }
    reset() { this.n = 0; return this; }
    grow(k) {
        if (this.n + k > this.buf.length) {
            const b = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
            b.set(this.buf.subarray(0, this.n));
            this.buf = b;
        }
    }
    i32(v) { this.grow(4); const b = this.buf, n = this.n; b[n] = v; b[n + 1] = v >> 8; b[n + 2] = v >> 16; b[n + 3] = v >> 24; this.n += 4; }
    i16(v) { this.grow(2); this.buf[this.n] = v; this.buf[this.n + 1] = v >> 8; this.n += 2; }
    point(p) { this.i32(p.x); this.i32(p.y); }
    raw(u8) { this.grow(u8.length); this.buf.set(u8, this.n); this.n += u8.length; }
    view() { return this.buf.subarray(0, this.n); }
}

const I32 = (v) => (b) => b.i32(v);
const I32A = (a) => (b) => { for (let i = 0; i < a.length; i++) b.i32(a[i]); };
const I16A = (a, n = a.length) => (b) => { for (let i = 0; i < n; i++) b.i16(a[i]); };
const PT = (p) => (b) => b.point(p);
const PTA = (a) => (b) => { for (const p of a) b.point(p); };
const RAW = (u8) => (b) => b.raw(u8);

/** The visitor: f(name, write) for values, t(name, text, max) for texts, in the port's order. */
function visitState(f, t) {
    f('rand', I32(randState() | 0));
    const d = G.g_pDecor;
    if (d) {
        const N = MAXCELX * MAXCELY;
        f('CDecor::m_decor', I16A(d.m_decor, N));
        f('CDecor::m_bigDecor', I16A(d.m_bigDecor, N));
        f('CDecor::m_balleTraj', RAW(d.m_balleTraj));
        f('CDecor::m_moveTraj', RAW(d.m_moveTraj));
        f('CDecor::m_moveObject', RAW(d.m_moveObject.bytes()));
        f('CDecor::m_keyPress', I32(d.m_keyPress));
        f('CDecor::m_lastKeyPress', I32(d.m_lastKeyPress));
        f('CDecor::m_posDecor', PT(d.m_posDecor));
        f('CDecor::m_dimDecor', PT(d.m_dimDecor));
        f('CDecor::m_posCelHili', PT(d.m_posCelHili));
        f('CDecor::m_dimCelHili', PT(d.m_dimCelHili));
        for (const m of ['m_liftEnd', 'm_phase', 'm_term', 'm_music', 'm_region', 'm_lastRegion', 'm_iconLift', 'm_time', 'm_bPause', 'm_nbRankCaisse']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_rankCaisse', I32A(d.m_rankCaisse));
        f('CDecor::m_nbLinkCaisse', I32(d.m_nbLinkCaisse));
        f('CDecor::m_linkCaisse', I32A(d.m_linkCaisse));
        f('CDecor::m_blupiPos', PT(d.m_blupiPos));
        f('CDecor::m_blupiValidPos', PT(d.m_blupiValidPos));
        f('CDecor::m_blupiAction', I32(d.m_blupiAction));
        f('CDecor::m_blupiDir', I32(d.m_blupiDir));
        f('CDecor::m_blupiPhase', I32(d.m_blupiPhase));
        f('CDecor::m_blupiVitesse', PT(d.m_blupiVitesse));
        f('CDecor::m_blupiIcon', I32(d.m_blupiIcon));
        f('CDecor::m_blupiSec', I32(d.m_blupiSec));
        f('CDecor::m_blupiChannel', I32(d.m_blupiChannel));
        f('CDecor::m_blupiVector', PT(d.m_blupiVector));
        for (const m of ['m_blupiTransport', 'm_blupiFocus', 'm_blupiAir', 'm_blupiHelico', 'm_blupiJeep', 'm_blupiTank',
            'm_blupiSkate', 'm_blupiNage', 'm_blupiSurf', 'm_blupiVent', 'm_blupiSuspend', 'm_blupiJumpAie', 'm_blupiShield',
            'm_blupiPower', 'm_blupiCloud', 'm_blupiHide', 'm_blupiOver', 'm_blupiInvert', 'm_blupiBalloon', 'm_blupiEcrase']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_blupiPosHelico', PT(d.m_blupiPosHelico));
        f('CDecor::m_blupiPosMagic', PT(d.m_blupiPosMagic));
        for (const m of ['m_blupiRestart', 'm_blupiFront', 'm_blupiBullet', 'm_blupiCle', 'm_blupiDynamite', 'm_blupiTimeNoAsc', 'm_blupiPerso', 'm_blupiNoBarre', 'm_blupiTimeShield',
            'm_blupiTimeFire', 'm_blupiTimeMockery', 'm_blupiTimeOuf', 'm_blupiActionOuf', 'm_blupiFifoNb']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_blupiFifoPos', PTA(d.m_blupiFifoPos));
        f('CDecor::m_blupiStartPos', PTA(d.m_blupiStartPos));
        f('CDecor::m_blupiStartDir', I32A(d.m_blupiStartDir));
        for (const m of ['m_bMulti', 'm_team', 'm_netPacketsSent', 'm_netPacketsSent2', 'm_netPacketsReceived', 'm_netPacketsReceived2']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_netBlupiPos', PTA(d.m_netBlupiPos));
        for (const m of ['m_netBlupiIcon', 'm_netBlupiSec', 'm_netBlupiTransport', 'm_netTransports', 'm_netTimes', 'm_netPrevTimes', 'm_netTimeSincePacket']) f('CDecor::' + m, I32A(d[m]));
        f('CDecor::m_netVitesses', PTA(d.m_netVitesses));
        f('CDecor::m_netBlupiPrevPos', PTA(d.m_netBlupiPrevPos));
        f('CDecor::m_netPacketPos', PT(d.m_netPacketPos));
        f('CDecor::m_netPacketIcon', I32(d.m_netPacketIcon));
        // NetMessage::data1 is canonicalised to 0 except for PK_OBJECTSTART (state_hash.cpp).
        f('CDecor::m_netMessages', (b) => {
            const bytes = new Uint8Array(d.m_netMessages.bytes());
            for (let i = 0; i < MAXNETMESSAGE; i++) if (((bytes[i * 8] << 24) >> 24) !== PK_OBJECTSTART) bytes[i * 8 + 1] = 0;
            b.raw(bytes);
        });
        for (const m of ['m_netMessageIndex1', 'm_netMessageIndex2', 'm_netMessageIndex3', 'm_notifTime', 'm_blupiLevel',
            'm_blupiEnergyUnused', 'm_bHelicoMarch', 'm_bHelicoStop', 'm_bJeepMarch', 'm_bJeepStop', 'm_bFoundCle', 'm_bPrivate',
            'm_bCheatDoors', 'm_bSuperBlupi', 'm_bDrawSecret', 'm_bBuildOfficialMissions', 'm_detectIcon', 'm_bNetPacked', 'm_bNetMovePredict', 'm_bNetDebug', 'm_bJoystick',
            'm_bDemoPlay', 'm_mission']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_doors', RAW(d.m_doors));
        for (const m of ['m_nbVies', 'm_nbTresor', 'm_totalTresor', 'm_goalPhase', 'm_scrollFollow']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_scrollPoint', PT(d.m_scrollPoint));
        f('CDecor::m_scrollAdd', PT(d.m_scrollAdd));
        for (const m of ['m_voyageIcon', 'm_voyageChannel', 'm_voyagePhase', 'm_voyageTotal']) f('CDecor::' + m, I32(d[m]));
        f('CDecor::m_voyageStart', PT(d.m_voyageStart));
        f('CDecor::m_voyageEnd', PT(d.m_voyageEnd));
        f('CDecor::m_decorAction', I32(d.m_decorAction));
        f('CDecor::m_decorPhase', I32(d.m_decorPhase));
        f('CDecor::m_lastDecorIndexes', I32A(d.m_lastDecorIndexes));
        t('CDecor::m_missionTitle', d.m_missionTitle, 100);
        for (const s of d.m_notifText) t('CDecor::m_notifText', s, 100);
        for (const j of d.m_jauges) {
            f('CDecor::m_jauges[].m_bHide', I32(j.m_bHide));
            f('CDecor::m_jauges[].m_pos', PT(j.m_pos));
            f('CDecor::m_jauges[].m_dim', PT(j.m_dim));
            f('CDecor::m_jauges[].m_type', I32(j.m_type));
            f('CDecor::m_jauges[].m_level', I32(j.m_level));
            f('CDecor::m_jauges[].m_bMinimizeRedraw', I32(j.m_bMinimizeRedraw));
            f('CDecor::m_jauges[].m_bRedraw', I32(j.m_bRedraw));
        }
    }
    const e = G.g_pEvent;
    if (e) {
        for (const m of ['m_joyIndex', 'm_gamer', 'm_textHiliStart', 'm_textHiliEnd', 'm_textCursorIndex']) f('CEvent::' + m, I32(e[m]));
        f('CEvent::m_bNamesExist', I32A(e.m_bNamesExist));
        for (const m of ['m_nbFiles', 'm_filePageOffset', 'm_fileIndex', 'm_saveIndex', 'm_nbVies', 'm_speed', 'm_mission',
            'm_private', 'm_multi', 'm_phase', 'm_index', 'm_6d30', 'm_bDrawMap', 'm_bPrivate', 'm_bMulti',
            'm_bBuildOfficialMissions', 'm_bFullScreen', 'm_mouseType', 'm_phaseAfterMovie', 'm_bRunMovie', 'm_keyPress', 'm_96b4']) f('CEvent::' + m, I32(e[m]));
        f('CEvent::m_oldMousePos', PT(e.m_oldMousePos));
        f('CEvent::m_bMousePress', I32(e.m_bMousePress));
        f('CEvent::m_bHili', I32(e.m_bHili));
        f('CEvent::m_fileWorld', I32A(e.m_fileWorld));
        f('CEvent::m_fileTime', I32A(e.m_fileTime));
        f('CEvent::m_posToolTips', PT(e.m_posToolTips));
        for (const m of ['m_mouseSprite', 'm_bWaitMouse', 'm_bHideMouse', 'm_bDisableMouse', 'm_bShowMouse', 'm_bMouseRelease',
            'm_rankCheat', 'm_posCheat', 'm_bMovie', 'm_9950', 'm_bAllMissions', 'm_bHiliInfoButton', 'm_tryPhase',
            'm_tryInsertCount', 'm_bDemoRec', 'm_bDemoPlay', 'm_demoTime', 'm_demoIndex', 'm_demoEnd', 'm_demoNumber',
            'm_introTime', 'm_bInfoHelp', 'm_9984']) f('CEvent::' + m, I32(e[m]));
        f('CEvent::m_menuDecor', I32A(e.m_menuDecor));
        t('CEvent::m_textInput', e.m_textInput, 100);
        t('CEvent::m_name', e.m_name, 100);
        t('CEvent::m_movieToStart', e.m_movieToStart, 260);
        t('CEvent::m_textToolTips', e.m_textToolTips, 50);
        t('CEvent::m_textToolTips2', e.m_textToolTips2, 50);
        for (const s of e.m_chatZone) t('CEvent::m_chatZone', s, 100);
        for (const b of e.m_buttons) {
            for (const m of ['m_type', 'm_bEnable', 'm_bDemo', 'm_bHide', 'm_message']) f('CEvent::m_buttons[].' + m, I32(b[m]));
            f('CEvent::m_buttons[].m_pos', PT(b.m_pos));
            f('CEvent::m_buttons[].m_dim', PT(b.m_dim));
            f('CEvent::m_buttons[].m_state', I32(b.m_state));
            f('CEvent::m_buttons[].m_mouseState', I32(b.m_mouseState));
            f('CEvent::m_buttons[].m_iconMenu', I32A(b.m_iconMenu));
            f('CEvent::m_buttons[].m_toolTips', I32A(b.m_toolTips));
            for (const m of ['m_nbMenu', 'm_nbToolTips', 'm_selMenu', 'm_bMouseDown', 'm_bMinimizeRedraw', 'm_bRedraw']) f('CEvent::m_buttons[].' + m, I32(b[m]));
        }
    }
}

const scratch = new Bytes();

function textBytes(s, max) {
    let n = s.indexOf('\0');
    if (n < 0) n = s.length;
    if (n > max) n = max;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
}

/** PortStateHash: one FNV-1a 64 over every member's bytes and size, as a 16-digit hex string. */
export function StateHash() {
    const h = new Fnv64(FNV_PORT);
    visitState(
        (name, write) => {
            write(scratch.reset());
            h.bytes(scratch.view());
            h.size(scratch.n);
        },
        (name, s, max) => {
            const b = textBytes(s, max);
            h.bytes(b);
            h.size(b.length);
        });
    return h.hex();
}

/** PortStateDump: "name size hash" per member, as the port's --state-dump writes it. */
export function StateDump() {
    const lines = [];
    const line = (name, bytes) => {
        const h = new Fnv64(FNV_PORT);
        h.bytes(bytes);
        lines.push(`${name.padEnd(36)} ${String(bytes.length).padStart(8)} ${h.hex()}`);
    };
    visitState((name, write) => { write(scratch.reset()); line(name, scratch.view()); }, (name, s, max) => line(name, textBytes(s, max)));
    return lines.join('\n') + '\n';
}
