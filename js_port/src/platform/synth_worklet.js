// MIDI music: a SoundFont 2 synthesizer and Standard MIDI File sequencer in an AudioWorklet (own
// implementation, written for this port; the SDL3 port uses TinySoundFont, and this follows its
// behaviour where the game can tell: one song at a time, channels reset to program 0 (channel 10:
// drums) at each play, the song ends when its last message is due, global gain -6 dB).
//
// Messages in: {type:'font', buffer} {type:'play', id, smf} {type:'stop', id} {type:'level', value}
// Messages out: {type:'ready', presets} {type:'ended', id} {type:'error', message}

const GAIN_DB = -6;
const MAX_VOICES = 64;
const BLOCK = 64;   // sequencer granularity in frames (TinySoundFont's effect block)

// -------------------------------------------------------------------------------------------------
// SoundFont 2

const G_START = 0, G_END = 1, G_STARTLOOP = 2, G_ENDLOOP = 3, G_START_COARSE = 4, G_MODLFO_PITCH = 5,
    G_VIBLFO_PITCH = 6, G_MODENV_PITCH = 7, G_FILTER_FC = 8, G_FILTER_Q = 9, G_MODLFO_FILTER = 10,
    G_MODENV_FILTER = 11, G_END_COARSE = 12, G_MODLFO_VOL = 13, G_PAN = 17, G_DELAY_MODLFO = 21,
    G_FREQ_MODLFO = 22, G_DELAY_VIBLFO = 23, G_FREQ_VIBLFO = 24, G_DELAY_MODENV = 25, G_ATTACK_MODENV = 26,
    G_HOLD_MODENV = 27, G_DECAY_MODENV = 28, G_SUSTAIN_MODENV = 29, G_RELEASE_MODENV = 30,
    G_KEY_MODENV_HOLD = 31, G_KEY_MODENV_DECAY = 32, G_DELAY_VOLENV = 33, G_ATTACK_VOLENV = 34,
    G_HOLD_VOLENV = 35, G_DECAY_VOLENV = 36, G_SUSTAIN_VOLENV = 37, G_RELEASE_VOLENV = 38,
    G_KEY_VOLENV_HOLD = 39, G_KEY_VOLENV_DECAY = 40, G_INSTRUMENT = 41, G_KEYRANGE = 43, G_VELRANGE = 44,
    G_STARTLOOP_COARSE = 45, G_KEYNUM = 46, G_VELOCITY = 47, G_ATTENUATION = 48, G_ENDLOOP_COARSE = 50,
    G_COARSE = 51, G_FINE = 52, G_SAMPLE = 53, G_MODES = 54, G_SCALE = 56, G_EXCLUSIVE = 57, G_ROOTKEY = 58;

function defaults() {
    const g = new Int16Array(61);
    g[G_FILTER_FC] = 13500;
    for (const k of [G_DELAY_MODLFO, G_DELAY_VIBLFO, G_DELAY_MODENV, G_ATTACK_MODENV, G_HOLD_MODENV, G_DECAY_MODENV,
        G_RELEASE_MODENV, G_DELAY_VOLENV, G_ATTACK_VOLENV, G_HOLD_VOLENV, G_DECAY_VOLENV, G_RELEASE_VOLENV]) g[k] = -12000;
    g[G_SCALE] = 100;
    g[G_ROOTKEY] = -1;
    g[G_KEYNUM] = -1;
    g[G_VELOCITY] = -1;
    return g;
}

function chunks(dv, start, end) {
    const out = [];
    let p = start;
    while (p + 8 <= end) {
        const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
        const size = dv.getUint32(p + 4, true);
        const c = { id, start: p + 8, size };
        if (id === 'LIST' || id === 'RIFF') c.type = String.fromCharCode(dv.getUint8(p + 8), dv.getUint8(p + 9), dv.getUint8(p + 10), dv.getUint8(p + 11));
        out.push(c);
        p += 8 + size + (size & 1);
    }
    return out;
}

function parseSf2(buffer) {
    const dv = new DataView(buffer);
    const riff = chunks(dv, 0, buffer.byteLength)[0];
    if (!riff || riff.id !== 'RIFF' || riff.type !== 'sfbk') throw new Error('not a SoundFont 2 file');
    let samples = null;
    const pdta = {};
    for (const c of chunks(dv, riff.start + 4, riff.start + riff.size)) {
        if (c.id !== 'LIST') continue;
        for (const s of chunks(dv, c.start + 4, c.start + c.size)) {
            if (c.type === 'sdta' && s.id === 'smpl') samples = new Int16Array(buffer.slice(s.start, s.start + (s.size & ~1)));
            if (c.type === 'pdta') pdta[s.id] = s;
        }
    }
    if (!samples || !pdta.phdr || !pdta.shdr) throw new Error('SoundFont without samples or presets');
    const rec = (name, size, read) => {
        const c = pdta[name];
        const n = Math.floor(c.size / size);
        const out = [];
        for (let i = 0; i < n; i++) out.push(read(c.start + i * size));
        return out;
    };
    const phdr = rec('phdr', 38, (p) => ({ preset: dv.getUint16(p + 20, true), bank: dv.getUint16(p + 22, true), bag: dv.getUint16(p + 24, true) }));
    const pbag = rec('pbag', 4, (p) => dv.getUint16(p, true));
    const pgen = rec('pgen', 4, (p) => ({ op: dv.getUint16(p, true), amount: dv.getInt16(p + 2, true), lo: dv.getUint8(p + 2), hi: dv.getUint8(p + 3) }));
    const inst = rec('inst', 22, (p) => dv.getUint16(p + 20, true));
    const ibag = rec('ibag', 4, (p) => dv.getUint16(p, true));
    const igen = rec('igen', 4, (p) => ({ op: dv.getUint16(p, true), amount: dv.getInt16(p + 2, true), lo: dv.getUint8(p + 2), hi: dv.getUint8(p + 3) }));
    const shdr = rec('shdr', 46, (p) => ({
        start: dv.getUint32(p + 20, true), end: dv.getUint32(p + 24, true), loopStart: dv.getUint32(p + 28, true),
        loopEnd: dv.getUint32(p + 32, true), rate: dv.getUint32(p + 36, true), pitch: dv.getUint8(p + 40),
        correction: dv.getInt8(p + 41), type: dv.getUint16(p + 44, true),
    }));

    // Zones as generator lists.
    const zones = (bags, gens, first, last) => {
        const out = [];
        for (let b = first; b < last; b++) {
            const list = gens.slice(bags[b], bags[b + 1]);
            out.push(list);
        }
        return out;
    };
    const ranged = (z) => {
        let keyLo = 0, keyHi = 127, velLo = 0, velHi = 127;
        for (const g of z) {
            if (g.op === G_KEYRANGE) { keyLo = g.lo; keyHi = g.hi; }
            if (g.op === G_VELRANGE) { velLo = g.lo; velHi = g.hi; }
        }
        return { keyLo, keyHi, velLo, velHi };
    };

    // Instruments: regions with absolute generators.
    const instruments = [];
    for (let i = 0; i + 1 < inst.length; i++) {
        const zs = zones(ibag, igen, inst[i], inst[i + 1]);
        let global = null;
        const regions = [];
        for (const z of zs) {
            const sample = z.find((g) => g.op === G_SAMPLE);
            if (!sample) {
                if (!global && regions.length === 0) global = z;
                continue;
            }
            const gen = defaults();
            for (const src of [global || [], z]) for (const g of src) if (g.op !== G_KEYRANGE && g.op !== G_VELRANGE && g.op < 61) gen[g.op] = g.amount;
            const r = ranged(z);
            if (global) {
                const gr = ranged(global);
                if (!z.some((g) => g.op === G_KEYRANGE)) { r.keyLo = gr.keyLo; r.keyHi = gr.keyHi; }
                if (!z.some((g) => g.op === G_VELRANGE)) { r.velLo = gr.velLo; r.velHi = gr.velHi; }
            }
            regions.push({ ...r, gen, sample: shdr[sample.amount] });
        }
        instruments.push(regions);
    }

    // Presets: preset zones add to the instrument's regions.
    const presets = new Map();
    for (let i = 0; i + 1 < phdr.length; i++) {
        const h = phdr[i];
        const zs = zones(pbag, pgen, h.bag, phdr[i + 1].bag);
        let global = null;
        const regions = [];
        for (const z of zs) {
            const instrument = z.find((g) => g.op === G_INSTRUMENT);
            if (!instrument) {
                if (!global && regions.length === 0) global = z;
                continue;
            }
            const add = new Int16Array(61);
            for (const src of [global || [], z]) for (const g of src) {
                if (g.op === G_KEYRANGE || g.op === G_VELRANGE || g.op === G_INSTRUMENT || g.op === G_SAMPLE || g.op >= 61) continue;
                add[g.op] = g.amount;
            }
            const pr = ranged(z);
            if (global) {
                const gr = ranged(global);
                if (!z.some((g) => g.op === G_KEYRANGE)) { pr.keyLo = gr.keyLo; pr.keyHi = gr.keyHi; }
                if (!z.some((g) => g.op === G_VELRANGE)) { pr.velLo = gr.velLo; pr.velHi = gr.velHi; }
            }
            for (const ir of instruments[instrument.amount] || []) {
                const keyLo = Math.max(pr.keyLo, ir.keyLo), keyHi = Math.min(pr.keyHi, ir.keyHi);
                const velLo = Math.max(pr.velLo, ir.velLo), velHi = Math.min(pr.velHi, ir.velHi);
                if (keyLo > keyHi || velLo > velHi) continue;
                const gen = Int16Array.from(ir.gen);
                for (let k = 0; k < 61; k++) {
                    if (k === G_START || k === G_END || k === G_STARTLOOP || k === G_ENDLOOP || k === G_START_COARSE ||
                        k === G_END_COARSE || k === G_STARTLOOP_COARSE || k === G_ENDLOOP_COARSE || k === G_MODES ||
                        k === G_EXCLUSIVE || k === G_ROOTKEY || k === G_KEYNUM || k === G_VELOCITY) continue;
                    gen[k] += add[k];
                }
                regions.push({ keyLo, keyHi, velLo, velHi, gen, sample: ir.sample });
            }
        }
        presets.set(h.bank * 128 + h.preset, regions);
    }
    return { samples, presets };
}

// -------------------------------------------------------------------------------------------------
// Standard MIDI File: all tracks merged, times in milliseconds (tempo map applied).

function parseSmf(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const str = (p) => String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
    let p = 0;
    // RIFF MIDI (RMID) wrapper.
    if (str(0) === 'RIFF' && str(8) === 'RMID') {
        p = 12;
        while (p + 8 <= bytes.length && str(p) !== 'data') p += 8 + dv.getUint32(p + 4, true);
        p += 8;
    }
    if (str(p) !== 'MThd') return null;
    const hlen = dv.getUint32(p + 4);
    const ntracks = dv.getUint16(p + 10);
    const division = dv.getUint16(p + 12);
    p += 8 + hlen;
    const events = [];
    let order = 0;
    for (let t = 0; t < ntracks && p + 8 <= bytes.length; t++) {
        if (str(p) !== 'MTrk') break;
        const len = dv.getUint32(p + 4);
        let q = p + 8;
        const end = Math.min(bytes.length, q + len);
        p = q + len;
        let tick = 0;
        let running = 0;
        const vlq = () => {
            let v = 0;
            for (let k = 0; k < 4 && q < end; k++) {
                const b = bytes[q++];
                v = (v << 7) | (b & 0x7f);
                if (!(b & 0x80)) break;
            }
            return v;
        };
        while (q < end) {
            tick += vlq();
            let status = bytes[q];
            if (status & 0x80) q++;
            else status = running;
            if (status === 0xff) {
                const type = bytes[q++];
                const l = vlq();
                if (type === 0x51 && l >= 3) events.push({ tick, order: order++, kind: 'tempo', value: (bytes[q] << 16) | (bytes[q + 1] << 8) | bytes[q + 2] });
                else events.push({ tick, order: order++, kind: 'meta' });
                q += l;
                if (type === 0x2f) break;
                continue;
            }
            if (status === 0xf0 || status === 0xf7) {
                q += vlq();
                continue;
            }
            running = status;
            const type = status & 0xf0;
            const ch = status & 0x0f;
            const a = bytes[q++];
            const b = type === 0xc0 || type === 0xd0 ? 0 : bytes[q++];
            events.push({ tick, order: order++, kind: 'midi', type, ch, a, b });
        }
    }
    events.sort((x, y) => x.tick - y.tick || x.order - y.order);
    // Ticks to milliseconds.
    let usPerQuarter = 500000;
    let lastTick = 0;
    let ms = 0;
    const smpte = division & 0x8000;
    const msPerTick = () => (smpte ? 1000 / ((256 - (division >> 8)) * (division & 0xff)) : usPerQuarter / 1000 / division);
    const out = [];
    for (const e of events) {
        ms += (e.tick - lastTick) * msPerTick();
        lastTick = e.tick;
        if (e.kind === 'tempo') usPerQuarter = e.value || 500000;
        if (e.kind === 'midi') out.push({ time: ms, type: e.type, ch: e.ch, a: e.a, b: e.b });
    }
    return { events: out, length: ms };
}

// -------------------------------------------------------------------------------------------------
// Voices

const tcToSec = (tc) => (tc <= -32768 ? 0 : Math.pow(2, tc / 1200));
const cbToGain = (cb) => Math.pow(10, -cb / 200);
const centsToHz = (c) => 8.176 * Math.pow(2, c / 1200);

class Envelope {
    // A SoundFont envelope: delay, attack (linear), hold, decay to sustain, release.
    constructor(gen, base, key, sustainIsVolume, rate) {
        const keyHold = sustainIsVolume ? G_KEY_VOLENV_HOLD : G_KEY_MODENV_HOLD;
        const keyDecay = sustainIsVolume ? G_KEY_VOLENV_DECAY : G_KEY_MODENV_DECAY;
        this.delay = tcToSec(gen[base]) * rate;
        this.attack = tcToSec(gen[base + 1]) * rate;
        this.hold = tcToSec(gen[base + 2] + (60 - key) * gen[keyHold]) * rate;
        this.decay = tcToSec(gen[base + 3] + (60 - key) * gen[keyDecay]) * rate;
        const sus = gen[base + 4];
        this.sustain = sustainIsVolume ? cbToGain(Math.max(0, sus)) : 1 - Math.min(1000, Math.max(0, sus)) / 1000;
        this.release = Math.max(tcToSec(gen[base + 5]) * rate, rate * 0.004);
        this.isVolume = sustainIsVolume;
        this.t = 0;
        this.stage = 0;   // 0 delay, 1 attack, 2 hold, 3 decay, 4 sustain, 5 release, 6 done
        this.level = 0;
        this.releaseFrom = 0;
    }

    next(n) {
        this.t += n;
        for (;;) {
            switch (this.stage) {
                case 0:
                    if (this.t < this.delay) return (this.level = 0);
                    this.t -= this.delay; this.stage = 1; continue;
                case 1:
                    if (this.t < this.attack) return (this.level = this.t / this.attack);
                    this.t -= this.attack; this.stage = 2; continue;
                case 2:
                    if (this.t < this.hold) return (this.level = 1);
                    this.t -= this.hold; this.stage = 3; continue;
                case 3:
                    if (this.t < this.decay) {
                        const f = this.t / this.decay;
                        // Volume: linear in dB (exponential gain); modulation: linear.
                        this.level = this.isVolume ? Math.pow(this.sustain, f) : 1 - (1 - this.sustain) * f;
                        return this.level;
                    }
                    this.stage = 4; continue;
                case 4:
                    return (this.level = this.sustain);
                case 5: {
                    if (this.t >= this.release) { this.stage = 6; return (this.level = 0); }
                    const f = this.t / this.release;
                    // From the release level down to -100 dB in the release time.
                    this.level = this.isVolume ? this.releaseFrom * Math.pow(1e-5, f) : this.releaseFrom * (1 - f);
                    return this.level;
                }
                default:
                    return (this.level = 0);
            }
        }
    }

    noteOff() {
        if (this.stage >= 5) return;
        this.releaseFrom = this.level;
        this.stage = 5;
        this.t = 0;
    }
}

class Voice {
    constructor(synth, ch, key, vel, region, rate) {
        const g = region.gen;
        const s = region.sample;
        this.ch = ch;
        this.key = key;
        this.region = region;
        this.channel = synth.channels[ch];
        this.exclusive = g[G_EXCLUSIVE];
        this.sustained = false;
        this.released = false;
        this.age = synth.clock;
        const vkey = g[G_KEYNUM] >= 0 ? g[G_KEYNUM] : key;
        const vvel = g[G_VELOCITY] >= 0 ? g[G_VELOCITY] : vel;
        this.start = s.start + g[G_START] + g[G_START_COARSE] * 32768;
        this.end = s.end + g[G_END] + g[G_END_COARSE] * 32768;
        this.loopStart = s.loopStart + g[G_STARTLOOP] + g[G_STARTLOOP_COARSE] * 32768;
        this.loopEnd = s.loopEnd + g[G_ENDLOOP] + g[G_ENDLOOP_COARSE] * 32768;
        this.mode = g[G_MODES] & 3;
        if (this.loopEnd <= this.loopStart || this.loopEnd > this.end) this.mode = 0;
        const root = g[G_ROOTKEY] >= 0 ? g[G_ROOTKEY] : s.pitch;
        this.pitchCents = (vkey - root) * g[G_SCALE] + g[G_COARSE] * 100 + g[G_FINE] + s.correction;
        this.rateRatio = s.rate / rate;
        this.pos = this.start;
        this.gain = cbToGain(Math.max(0, g[G_ATTENUATION])) * (vvel / 127);
        this.pan = Math.max(-500, Math.min(500, g[G_PAN])) / 1000;
        this.volEnv = new Envelope(g, G_DELAY_VOLENV, vkey, true, rate);
        this.modEnv = new Envelope(g, G_DELAY_MODENV, vkey, false, rate);
        this.modEnvPitch = g[G_MODENV_PITCH];
        this.modEnvFilter = g[G_MODENV_FILTER];
        this.filterFc = g[G_FILTER_FC];
        this.filterQ = Math.max(0, g[G_FILTER_Q]);
        this.useFilter = this.filterFc < 13500 || this.modEnvFilter !== 0 || g[G_MODLFO_FILTER] !== 0;
        this.vib = { delay: tcToSec(g[G_DELAY_VIBLFO]) * rate, freq: centsToHz(g[G_FREQ_VIBLFO]) / rate, toPitch: g[G_VIBLFO_PITCH], phase: 0 };
        this.mod = { delay: tcToSec(g[G_DELAY_MODLFO]) * rate, freq: centsToHz(g[G_FREQ_MODLFO]) / rate, toPitch: g[G_MODLFO_PITCH],
            toFilter: g[G_MODLFO_FILTER], toVol: g[G_MODLFO_VOL], phase: 0 };
        this.t = 0;
        this.z1 = this.z2 = this.z1r = this.z2r = 0;
        this.done = false;
        this.rate = rate;
        this.samples = synth.samples;
    }

    noteOff() {
        this.released = true;
        this.volEnv.noteOff();
        this.modEnv.noteOff();
        if (this.mode === 3) this.mode = 0;   // loop until release, then play on to the end
    }

    lfo(l, n) {
        if (this.t < l.delay) return 0;
        l.phase = (l.phase + l.freq * n) % 1;
        const p = l.phase;
        return p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4;   // triangle -1..1
    }

    render(outL, outR, offset, n, master) {
        const ch = this.channel;
        const env = this.volEnv.next(n);
        const menv = this.modEnv.next(n);
        const vib = this.vib.toPitch ? this.lfo(this.vib, n) : 0;
        const mod = (this.mod.toPitch || this.mod.toFilter || this.mod.toVol) ? this.lfo(this.mod, n) : 0;
        this.t += n;
        if (this.volEnv.stage === 6 || (this.released && env < 1e-5)) { this.done = true; return; }
        const cents = this.pitchCents + ch.bend * ch.bendRange + menv * this.modEnvPitch + vib * this.vib.toPitch + mod * this.mod.toPitch;
        const step = Math.pow(2, cents / 1200) * this.rateRatio;
        let gain = this.gain * env * ch.volume * master * (this.mod.toVol ? cbToGain(mod * this.mod.toVol) : 1);
        const pan = Math.max(-0.5, Math.min(0.5, this.pan + ch.pan));
        const gl = gain * Math.sqrt(0.5 - pan), gr = gain * Math.sqrt(0.5 + pan);
        // Low-pass (biquad), coefficients per block.
        let b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
        const filter = this.useFilter;
        if (filter) {
            const fc = Math.min(this.rate * 0.45, centsToHz(this.filterFc + menv * this.modEnvFilter + mod * this.mod.toFilter));
            const q = Math.pow(10, this.filterQ / 200);
            const w = 2 * Math.PI * fc / this.rate;
            const alpha = Math.sin(w) / (2 * q);
            const cw = Math.cos(w);
            const a0 = 1 + alpha;
            b0 = (1 - cw) / 2 / a0; b1 = (1 - cw) / a0; b2 = b0; a1 = -2 * cw / a0; a2 = (1 - alpha) / a0;
        }
        const smp = this.samples;
        let pos = this.pos;
        const loop = this.mode === 1 || this.mode === 3;
        const ls = this.loopStart, le = this.loopEnd, end = this.end;
        let z1 = this.z1, z2 = this.z2;
        for (let i = 0; i < n; i++) {
            if (loop) { while (pos >= le) pos -= le - ls; }
            else if (pos >= end - 1) { this.done = true; break; }
            const ip = pos | 0;
            const fr = pos - ip;
            const nxt = loop && ip + 1 >= le ? ls : ip + 1;
            let x = (smp[ip] + (smp[nxt] - smp[ip]) * fr) / 32768;
            if (filter) {
                const y = b0 * x + z1;
                z1 = b1 * x - a1 * y + z2;
                z2 = b2 * x - a2 * y;
                x = y;
            }
            outL[offset + i] += x * gl;
            outR[offset + i] += x * gr;
            pos += step;
        }
        this.z1 = z1; this.z2 = z2;
        this.pos = pos;
    }
}

// -------------------------------------------------------------------------------------------------

class Channel {
    constructor(ch) { this.reset(ch); }
    reset(ch) {
        this.drums = ch === 9;
        this.bank = 0;
        this.program = 0;
        this.vol = 100 / 127;
        this.expr = 1;
        this.volume = this.vol * this.expr;
        this.pan = 0;
        this.bend = 0;           // -1..1
        this.bendRange = 200;    // cents
        this.sustain = false;
        this.rpn = 0x3fff;
    }
}

class SynthProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.font = null;
        this.samples = null;
        this.voices = [];
        this.channels = Array.from({ length: 16 }, (_, i) => new Channel(i));
        this.song = null;
        this.cursor = 0;
        this.msec = 0;
        this.id = 0;
        this.level = 1;
        this.master = Math.pow(10, GAIN_DB / 20);
        this.clock = 0;
        this.port.onmessage = (e) => this.message(e.data);
    }

    message(m) {
        try {
            if (m.type === 'font') {
                this.font = parseSf2(m.buffer);
                this.samples = this.font.samples;
                this.port.postMessage({ type: 'ready', presets: this.font.presets.size });
            } else if (m.type === 'play') {
                const song = parseSmf(new Uint8Array(m.smf));
                this.resetChannels();
                this.song = song;
                this.cursor = 0;
                this.msec = 0;
                this.id = song ? m.id : 0;
                if (!song) this.port.postMessage({ type: 'ended', id: m.id });
            } else if (m.type === 'stop') {
                if (m.id === this.id) {
                    this.song = null;
                    this.id = 0;
                    this.resetChannels();
                }
            } else if (m.type === 'level') {
                this.level = m.value;
            }
        } catch (err) {
            this.port.postMessage({ type: 'error', message: String(err && err.message || err) });
        }
    }

    resetChannels() {
        this.voices = [];
        this.channels.forEach((c, i) => c.reset(i));
    }

    preset(c) {
        const p = this.font.presets;
        const bank = c.drums ? 128 : c.bank;
        return p.get(bank * 128 + c.program) || (c.drums ? p.get(128 * 128) : p.get(c.program)) || p.get(0) || [];
    }

    noteOn(ch, key, vel) {
        if (!this.font) return;
        if (vel === 0) return this.noteOff(ch, key);
        const c = this.channels[ch];
        for (const r of this.preset(c)) {
            if (key < r.keyLo || key > r.keyHi || vel < r.velLo || vel > r.velHi) continue;
            const v = new Voice(this, ch, key, vel, r, sampleRate);
            if (v.exclusive) for (const o of this.voices) if (o.ch === ch && o.exclusive === v.exclusive) o.done = true;
            if (this.voices.length >= MAX_VOICES) {
                // Steal the oldest released voice, else the oldest.
                let k = this.voices.findIndex((o) => o.released);
                if (k < 0) k = 0;
                this.voices.splice(k, 1);
            }
            this.voices.push(v);
        }
        this.clock++;
    }

    noteOff(ch, key) {
        const c = this.channels[ch];
        for (const v of this.voices) {
            if (v.ch !== ch || v.key !== key || v.released) continue;
            if (c.sustain) v.sustained = true;
            else v.noteOff();
        }
    }

    control(ch, cc, value) {
        const c = this.channels[ch];
        switch (cc) {
            case 0: c.bank = value; break;
            case 7: c.vol = value / 127; c.volume = c.vol * c.expr; break;
            case 11: c.expr = value / 127; c.volume = c.vol * c.expr; break;
            case 10: c.pan = (value - 64) / 128; break;
            case 64:
                c.sustain = value >= 64;
                if (!c.sustain) for (const v of this.voices) if (v.ch === ch && v.sustained) { v.sustained = false; v.noteOff(); }
                break;
            case 100: c.rpn = (c.rpn & 0x3f80) | value; break;
            case 101: c.rpn = (c.rpn & 0x7f) | (value << 7); break;
            case 6: if (c.rpn === 0) c.bendRange = value * 100; break;
            case 120: for (const v of this.voices) if (v.ch === ch) v.done = true; break;
            case 121: c.vol = 100 / 127; c.expr = 1; c.volume = c.vol; c.pan = 0; c.bend = 0; c.sustain = false; break;
            case 123: for (const v of this.voices) if (v.ch === ch) v.noteOff(); break;
            default: break;
        }
    }

    dispatch(e) {
        switch (e.type) {
            case 0x90: this.noteOn(e.ch, e.a, e.b); break;
            case 0x80: this.noteOff(e.ch, e.a); break;
            case 0xb0: this.control(e.ch, e.a, e.b); break;
            case 0xc0: this.channels[e.ch].program = e.a; break;
            case 0xe0: this.channels[e.ch].bend = (((e.b << 7) | e.a) - 8192) / 8192; break;
            default: break;
        }
    }

    process(inputs, outputs) {
        const out = outputs[0];
        const L = out[0], R = out[1] || out[0];
        const frames = L.length;
        if (!this.font) return true;
        const master = this.master * this.level;
        for (let done = 0; done < frames; done += BLOCK) {
            const n = Math.min(BLOCK, frames - done);
            if (this.song) {
                this.msec += n * 1000 / sampleRate;
                const ev = this.song.events;
                while (this.cursor < ev.length && this.msec >= ev[this.cursor].time) this.dispatch(ev[this.cursor++]);
                if (this.cursor >= ev.length && this.msec >= this.song.length) {
                    // The end of the sequence: the MCI sequencer completed the play command here.
                    this.port.postMessage({ type: 'ended', id: this.id });
                    this.song = null;
                }
            }
            for (const v of this.voices) if (!v.done) v.render(L, R, done, n, master);
            if (this.voices.some((v) => v.done)) this.voices = this.voices.filter((v) => !v.done);
        }
        if (R !== L && out.length < 2) return true;
        return true;
    }
}

registerProcessor('blupi-synth', SynthProcessor);
