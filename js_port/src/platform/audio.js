// Sound effects on Web Audio: one voice per buffer, like the DirectSound secondary buffers the
// original created per channel and the SDL3 port's software mixer (port/common/platform/audio.cpp):
// play keeps the position (a finished buffer replays from the start), stop keeps it, rewind sets it
// to 0; volume and pan in hundredths of a decibel with the port's law (gain 10^(v/2000), the other
// side attenuated by 10^(-|pan|/2000)). A voice is an AudioBufferSourceNode through two GainNodes
// into a stereo ChannelMergerNode; the master gain is the page's volume setting.

export class AudioMixer {
    constructor() {
        this.ctx = null;
        this.voices = [];
        this.master = null;
        this.masterLevel = 1;
        this.musicNode = null;
    }

    /** Creates the context (call from a user gesture, or it starts suspended). */
    ensure() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
            return this.ctx;
        }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.masterLevel;
        this.master.connect(this.ctx.destination);
        return this.ctx;
    }

    setMasterLevel(level) {
        this.masterLevel = level;
        if (this.master) this.master.gain.value = level;
    }

    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

    /** PCM as stored in the wave data chunk (8-bit unsigned or 16-bit signed, mono or stereo). */
    createBuffer(pcm, frequency, bitsPerSample, channels) {
        if (!pcm || pcm.length === 0 || (bitsPerSample !== 8 && bitsPerSample !== 16) || (channels !== 1 && channels !== 2) ||
            frequency < 100 || frequency > 100000 || pcm.length % (channels * (bitsPerSample / 8)) !== 0) return -1;
        const frames = pcm.length / (channels * (bitsPerSample / 8));
        const data = [new Float32Array(frames), new Float32Array(frames)];
        const dv = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
        for (let i = 0; i < frames; i++) {
            for (let c = 0; c < 2; c++) {
                const ch = channels === 2 ? c : 0;
                const k = i * channels + ch;
                data[c][i] = bitsPerSample === 8 ? (pcm[k] - 128) / 128 : dv.getInt16(k * 2, true) / 32768;
            }
        }
        let id = 0;
        while (id < this.voices.length && this.voices[id]) id++;
        this.voices[id] = {
            data, frequency, frames, buffer: null,
            pos: 0, playing: false, loop: false, volume: 0, pan: 0,
            source: null, startedAt: 0, startPos: 0, gainL: null, gainR: null,
        };
        return id;
    }

    destroyBuffer(id) {
        const v = this.voices[id];
        if (!v) return;
        this.halt(v);
        this.voices[id] = null;
    }

    gains(v) {
        const g = Math.pow(10, v.volume / 2000);
        let left = g, right = g;
        if (v.pan < 0) right *= Math.pow(10, v.pan / 2000);
        if (v.pan > 0) left *= Math.pow(10, -v.pan / 2000);
        return [left, right];
    }

    /** Where the voice is now (frames). */
    position(v) {
        if (!v.playing || !v.source || !this.ctx) return v.pos;
        const played = Math.floor((this.ctx.currentTime - v.startedAt) * v.frequency);
        let pos = v.startPos + played;
        if (v.loop) pos %= v.frames;
        else if (pos >= v.frames) {
            pos = v.frames;
            v.playing = false;
        }
        return pos;
    }

    halt(v) {
        if (v.source) {
            v.pos = this.position(v);
            v.source.onended = null;
            try { v.source.stop(); } catch (e) { /* not started */ }
            v.source.disconnect();
            v.source = null;
        }
    }

    play(id, loop) {
        const v = this.voices[id];
        if (!v) return;
        const ctx = this.ensure();
        if (v.playing && v.source) {
            if (v.loop !== loop) {
                v.pos = this.position(v);
                this.halt(v);
                v.loop = loop;
                this.start(v);
            }
            return;
        }
        if (v.pos >= v.frames) v.pos = 0;   // a finished buffer replays from the start
        v.loop = loop;
        v.playing = true;
        if (ctx) this.start(v);
    }

    start(v) {
        const ctx = this.ctx;
        if (!v.buffer) {
            v.buffer = ctx.createBuffer(2, v.frames, v.frequency);
            v.buffer.copyToChannel(v.data[0], 0);
            v.buffer.copyToChannel(v.data[1], 1);
        }
        if (!v.gainL) {
            const splitter = ctx.createChannelSplitter(2);
            const merger = ctx.createChannelMerger(2);
            v.gainL = ctx.createGain();
            v.gainR = ctx.createGain();
            splitter.connect(v.gainL, 0);
            splitter.connect(v.gainR, 1);
            v.gainL.connect(merger, 0, 0);
            v.gainR.connect(merger, 0, 1);
            merger.connect(this.master);
            v.input = splitter;
        }
        const [l, r] = this.gains(v);
        v.gainL.gain.value = l;
        v.gainR.gain.value = r;
        const src = ctx.createBufferSource();
        src.buffer = v.buffer;
        src.loop = v.loop;
        src.connect(v.input);
        v.startedAt = ctx.currentTime;
        v.startPos = v.pos;
        src.onended = () => {
            if (v.source === src && !v.loop) {
                v.playing = false;
                v.pos = v.frames;
                v.source = null;
            }
        };
        src.start(0, v.pos / v.frequency);
        v.source = src;
        v.playing = true;
    }

    stop(id) {
        const v = this.voices[id];
        if (!v) return;
        this.halt(v);
        v.playing = false;
    }

    rewind(id) {
        const v = this.voices[id];
        if (!v) return;
        if (v.playing && v.source) {
            this.halt(v);
            v.pos = 0;
            this.start(v);
        } else v.pos = 0;
    }

    setVolume(id, hundredthsDb) {
        if (hundredthsDb < -10000 || hundredthsDb > 0) return;
        const v = this.voices[id];
        if (!v) return;
        v.volume = hundredthsDb;
        this.applyGains(v);
    }

    setPan(id, hundredthsDb) {
        if (hundredthsDb < -10000 || hundredthsDb > 10000) return;
        const v = this.voices[id];
        if (!v) return;
        v.pan = hundredthsDb;
        this.applyGains(v);
    }

    applyGains(v) {
        if (!v.gainL) return;
        const [l, r] = this.gains(v);
        v.gainL.gain.value = l;
        v.gainR.gain.value = r;
    }

    isPlaying(id) {
        const v = this.voices[id];
        if (!v) return false;
        this.position(v);
        return v.playing;
    }
}
