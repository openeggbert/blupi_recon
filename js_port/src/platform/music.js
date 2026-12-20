// MIDI music for the game (the SDL3 port's platform/music.h): one song at a time, the end of a song
// reported for MCI's MM_MCINOTIFY, the game's MIDI volume as a linear level. The synthesizer runs
// in an AudioWorklet (synth_worklet.js) with a SoundFont: GeneralUser GS served with the page, or
// the player's own .sf2 from IndexedDB. CD-audio stand-ins (Speedy Blupi 2's tracks, WAV/Ogg/FLAC)
// are decoded by the browser and played as an AudioBufferSourceNode.

export class MusicPlayer {
    constructor(mixer) {
        this.mixer = mixer;
        this.ctx = mixer.ctx;
        this.node = null;
        this.levelGain = null;   // the game's MIDI volume
        this.masterGain = null;  // the page's volume
        this.nextId = 0;
        this.current = 0;
        this.finished = [];
        this.ready = false;
        this.track = null;       // a playing CD-audio stand-in
    }

    async init(sf2) {
        const ctx = this.ctx;
        await ctx.audioWorklet.addModule(new URL('./synth_worklet.js', import.meta.url));
        this.node = new AudioWorkletNode(ctx, 'blupi-synth', { numberOfInputs: 0, outputChannelCount: [2] });
        this.levelGain = ctx.createGain();
        this.masterGain = ctx.createGain();
        this.node.connect(this.levelGain);
        this.levelGain.connect(this.masterGain);
        this.masterGain.connect(ctx.destination);
        const ready = new Promise((resolve, reject) => {
            this.node.port.onmessage = (e) => {
                const m = e.data;
                if (m.type === 'ready') resolve(m);
                else if (m.type === 'error') reject(new Error(m.message));
                else if (m.type === 'ended') this.ended(m.id);
            };
        });
        const copy = sf2.slice(0);
        this.node.port.postMessage({ type: 'font', buffer: copy }, [copy]);
        await ready;
        this.node.port.onmessage = (e) => {
            const m = e.data;
            if (m.type === 'ended') this.ended(m.id);
        };
        this.ready = true;
    }

    ended(id) {
        if (id !== 0 && id === this.current) {
            this.finished.push(id);
            this.current = 0;
        }
    }

    hasSoundfont() { return this.ready; }

    /** Starts a Standard MIDI File; returns a song id (never 0). */
    play(data) {
        if (!this.ready) return 0;
        this.stopTrack();
        const id = ++this.nextId;
        this.current = id;
        this.finished = this.finished.filter((f) => f !== id);
        const copy = data.slice().buffer;
        this.node.port.postMessage({ type: 'play', id, smf: copy }, [copy]);
        return id;
    }

    /** A CD-audio stand-in (WAV, Ogg Vorbis, FLAC): decoded asynchronously, played once. */
    playTrack(data) {
        const id = ++this.nextId;
        if (this.current && this.node) this.node.port.postMessage({ type: 'stop', id: this.current });
        this.stopTrack();
        this.current = id;
        const copy = data.slice().buffer;
        this.ctx.decodeAudioData(copy).then((buffer) => {
            if (this.current !== id) return;
            const src = this.ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(this.levelGain || this.ctx.destination);
            src.onended = () => { if (this.track && this.track.src === src) { this.track = null; this.ended(id); } };
            src.start();
            this.track = { src, id };
        }).catch(() => this.ended(id));
        return id;
    }

    stopTrack() {
        if (!this.track) return;
        const t = this.track;
        this.track = null;
        t.src.onended = null;
        try { t.src.stop(); } catch (e) { /* not started */ }
        t.src.disconnect();
    }

    /** Stops the song if it is still current; true when it had not reached its end. */
    stop(id) {
        if (id === 0 || id !== this.current) {
            this.finished = this.finished.filter((f) => f !== id);
            return false;
        }
        if (this.node) this.node.port.postMessage({ type: 'stop', id });
        if (this.track && this.track.id === id) this.stopTrack();
        this.current = 0;
        return true;
    }

    takeFinished() { return this.finished.length ? this.finished.shift() : 0; }

    setLevel(level) { if (this.levelGain) this.levelGain.gain.value = level; }

    setMasterLevel(level) { if (this.masterGain) this.masterGain.gain.value = level; }

    suspend() {}
    resume() {}

    close() {
        if (this.current && this.node) this.node.port.postMessage({ type: 'stop', id: this.current });
        this.stopTrack();
        if (this.node) this.node.disconnect();
        if (this.masterGain) this.masterGain.disconnect();
        this.current = 0;
    }
}
