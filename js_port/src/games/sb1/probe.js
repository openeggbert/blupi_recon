// Test-only state probes (the SDL3 port's --probe, port/games/sb1/game/probe.cpp): set drawing
// states the recorded demos and the menu scripts never reach. "FRAME what args" applies before that
// frame's tick, "FRAME @draw what args" right before drawing. Never used in play.

import { G } from './globals.js';

export function loadProbes(text) {
    const probes = [];
    for (const line of text.split('\n')) {
        if (line.startsWith('#')) continue;
        const m = line.match(/^\s*(\S+)\s+(\S+)\s*(.*)$/);
        if (!m) continue;
        const [first, last] = m[1].includes('-') ? m[1].split('-').map((v) => parseInt(v, 10)) : [parseInt(m[1], 10), parseInt(m[1], 10)];
        let what = m[2];
        let args = m[3];
        const beforeDraw = what === '@draw';
        if (beforeDraw) {
            const n = args.match(/^(\S+)\s*(.*)$/);
            if (!n) continue;
            what = n[1];
            args = n[2];
        }
        const hash = args.indexOf('#');
        if (hash >= 0) args = args.slice(0, hash);
        args = args.replace(/[\s]+$/, '');
        probes.push({ first, last, beforeDraw, what, args });
    }
    return probes;
}

export function applyProbes(probes, frame, beforeDraw) {
    const d = G.g_pDecor;
    if (!d) return;
    for (const p of probes) {
        if (frame < p.first || frame > p.last || p.beforeDraw !== beforeDraw) continue;
        const nums = p.args.split(/\s+/).filter((x) => x.length).map((x) => parseInt(x, 10));
        if (p.what === 'effect') {
            const [kind, t] = p.args.split(/\s+/);
            d.m_blupiShield = kind === 'shield' ? 1 : 0;
            d.m_blupiPower = kind === 'power' ? 1 : 0;
            d.m_blupiCloud = kind === 'cloud' ? 1 : 0;
            d.m_blupiHide = kind === 'hide' ? 1 : 0;
            d.m_blupiTimeShield = t !== undefined ? parseInt(t, 10) : 100;
        } else if (p.what === 'front') d.m_blupiFront = nums[0] !== 0 ? 1 : 0;
        else if (p.what === 'notify') d.NotifPush(p.args.slice(0, 99));
        else if (p.what === 'mission') d.m_mission = nums[0] | 0;
        else if (p.what === 'private') d.m_bPrivate = nums[0] !== 0 ? 1 : 0;
        else if (p.what === 'multi') d.m_bMulti = nums[0] !== 0 ? 1 : 0;
        else if (p.what === 'netblupi') {
            const [player = 0, icon = -1, dx = 0, dy = 0, sec = 0, transport = 2] = nums;
            if (player < 0 || player >= 4) continue;
            d.m_netBlupiPos[player] = { x: d.m_blupiPos.x + dx, y: d.m_blupiPos.y + dy };
            d.m_netBlupiIcon[player] = icon;
            d.m_netBlupiSec[player] = sec;
            d.m_netBlupiTransport[player] = transport;
            if (G.g_pNetwork) G.g_pNetwork.m_players[player].team = player;
        } else {
            G.info(`unknown probe '${p.what}' at frame ${frame}`);
        }
    }
}
