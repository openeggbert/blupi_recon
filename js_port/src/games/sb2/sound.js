// CSound after the SDL3 port's replacement of src/sound.cpp (port/games/sb1/game/sound.cpp and
// port/common/sound/sound_port.h).
//
// Sound effects keep the historical bodies (volume and pan in DirectSound hundredths of a dB,
// per-Blupi channel stealing, the .blp wave header); the buffers go to the mixer G.audio
// (src/platform/audio.js in the browser, absent in headless runs). MIDI music keeps the MCI
// sequencer flow: one "device" per song, MM_MCINOTIFY(MCI_NOTIFY_SUCCESSFUL) at its end,
// MCI_NOTIFY_ABORTED when a playing song is closed; the sequencer is G.music (the SoundFont
// synthesizer). Without a SoundFont PlayMusic fails like an MCI open failure, logged once.

import { sprintf } from '../../core/c.js';
import { PostMessage } from '../../platform/messages.js';
import { G } from './globals.js';
import { OutputDebug } from './misc.js';
// @imports-begin
import {
    LXIMAGE, LYIMAGE, MAXBLUPI, MAXSOUND, MAXVOLUME, MCI_NOTIFY_ABORTED, MCI_NOTIFY_SUCCESSFUL,
    MM_MCINOTIFY,
} from './generated/constants.js';
// @imports-end

const MIDI_VOLUME_TABLE = [
    0x00000000, 0x11111111, 0x22222222, 0x33333333, 0x44444444, 0x55555555, 0x66666666,
    0x77777777, 0x88888888, 0x99999999, 0xAAAAAAAA, 0xBBBBBBBB, 0xCCCCCCCC, 0xDDDDDDDD,
    0xEEEEEEEE, 0xF222F222, 0xF555F555, 0xF777F777, 0xFAAAFAAA, 0xFDDDFDDD, 0xFFFFFFFF,
];

// MCI state of the sequencer: the song whose MCI_PLAY asked for MCI_NOTIFY.
let s_notifyDevice = 0;
let s_musicReported = false;
let s_trackReported = false;

/** Posts MM_MCINOTIFY(MCI_NOTIFY_SUCCESSFUL) when the notified song reached its end. */
export function PortSoundPoll() {
    const finished = G.music ? G.music.takeFinished() : 0;
    if (finished !== 0 && finished === s_notifyDevice) {
        OutputDebug(`MIDI end of song (device ${finished}): MCI_NOTIFY_SUCCESSFUL\n`);
        PostMessage(null, MM_MCINOTIFY, MCI_NOTIFY_SUCCESSFUL, finished);
        s_notifyDevice = 0;
    }
}

/** midiOutSetVolume's table (low word = left channel) as the synthesizer's output level. */
export function InitMidiVolume(volume) {
    if (volume < 0) volume = 0;
    if (volume > MAXVOLUME) volume = MAXVOLUME;
    if (G.music) G.music.setLevel((MIDI_VOLUME_TABLE[volume] & 0xffff) / 65535);
}

function u32(d, o) { return (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0; }
function u16(d, o) { return d[o] | (d[o + 1] << 8); }

export class CSound {
    constructor() {
        this.m_bEnable = 0;
        this.m_bState = 0;
        this.m_MidiDeviceID = 0;
        this.m_music = 0;
        this.m_bCDAudio = 1;   // the historical constructor; ReadConfig/DoInit selects the installed mode
        this.m_audioVolume = 20;
        this.m_midiVolume = 10;
        this.m_lastMidiVolume = 0;
        this.m_nbSuspendSkip = 0;
        this.m_lpDSB = new Array(MAXSOUND).fill(null);   // mixer buffer ids
        this.m_channelBlupi = new Int16Array(MAXBLUPI).fill(-1);
    }

    destroy() {
        if (this.m_bEnable) InitMidiVolume(15);   // remet un volume moyen !
        for (let i = 0; i < MAXSOUND; i++) this.Flush(i);
    }

    Create(hWnd) {
        this.m_bEnable = 1;
        return 1;
    }

    GetEnable() { return this.m_bEnable; }
    SetState(bState) { this.m_bState = bState; }
    SetAudioVolume(volume) { this.m_audioVolume = volume; }
    GetAudioVolume() { return this.m_bEnable ? this.m_audioVolume : 0; }
    SetMidiVolume(volume) { this.m_midiVolume = volume; }
    GetMidiVolume() { return this.m_bEnable ? this.m_midiVolume : 0; }

    // Cache tous les fichiers son (.wav).
    CacheAll() {
        if (!this.m_bEnable) return;
        for (let i = 0; i < MAXSOUND; i++) {
            if (!this.Cache(i, sprintf('sound\\sound%.3d.blp', i))) break;
        }
    }

    // Charge un fichier son (.wav).
    Cache(channel, pFilename) {
        if (!this.m_bEnable) return 0;
        if (channel < 0 || channel >= MAXSOUND) return 0;
        if (this.m_lpDSB[channel] !== null) this.Flush(channel);
        return this.CreateBufferFromWaveFile(channel, pFilename);
    }

    // Décharge un son.
    Flush(channel) {
        if (!this.m_bEnable) return;
        if (channel < 0 || channel >= MAXSOUND) return;
        if (this.m_lpDSB[channel] !== null) {
            if (G.audio) G.audio.destroyBuffer(this.m_lpDSB[channel]);
            this.m_lpDSB[channel] = null;
        }
    }

    /** The historical 44-byte wave header, then exactly dwDSize bytes of PCM. */
    CreateBufferFromWaveFile(dwBuf, pFileName) {
        const data = G.vfs ? G.vfs.read(pFileName) : null;
        if (!data || data.length < 44) return 0;
        const wChnls = u16(data, 22);
        const dwSRate = u32(data, 24);
        const wBlkAlign = u16(data, 32);
        const bitsPerSample = u16(data, 34);
        const dwSize = u32(data, 40);
        const bStereo = wChnls > 1;
        if (dwSize < 4 || dwSize > 0x0fffffff || wBlkAlign !== (((bStereo ? 2 : 1) * bitsPerSample) / 8 | 0)) return 0;
        if (44 + dwSize > data.length) return 0;
        const pcm = data.subarray(44, 44 + dwSize);
        // Headless runs have no mixer; the channel still counts as loaded, as with a buffer.
        const id = G.audio ? G.audio.createBuffer(pcm, dwSRate, bitsPerSample, bStereo ? 2 : 1) : dwBuf + 1;
        if (id < 0) return 0;
        this.m_lpDSB[dwBuf] = id;
        return 1;
    }

    PlaySoundDS(channel, volume, pan, playFlag) {
        if (!this.m_bEnable || !this.m_bState || this.m_audioVolume === 0) return 1;

        volume -= (MAXVOLUME - this.m_audioVolume) * (((10000 / 4) / MAXVOLUME) | 0);
        if (volume <= ((-10000 / 4) | 0)) return 1;

        if (channel < 0 || channel >= MAXSOUND) return 0;
        if (this.m_lpDSB[channel] === null) return 0;

        if (G.audio) {
            G.audio.setVolume(this.m_lpDSB[channel], volume);
            G.audio.setPan(this.m_lpDSB[channel], pan);
            if (playFlag !== undefined) G.audio.play(this.m_lpDSB[channel], playFlag !== 0);   // DSBPLAY_LOOPING == 1
        }
        return 1;
    }

    StopSound(channel) {
        if (!this.m_bEnable || !this.m_bState || this.m_audioVolume === 0) return 1;
        if (channel < 0 || channel >= MAXSOUND) return 0;
        if (this.m_lpDSB[channel] === null) return 0;
        if (G.audio) {
            G.audio.stop(this.m_lpDSB[channel]);
            G.audio.rewind(this.m_lpDSB[channel]);
        }
        return 1;
    }

    PlayImage(channel, pos, rank = -1, playFlag = 0) {
        if (rank >= 0 && rank < MAXBLUPI) {
            const stopCh = this.m_channelBlupi[rank];
            if (stopCh >= 0 && this.m_lpDSB[stopCh] !== null && G.audio) {
                G.audio.stop(this.m_lpDSB[stopCh]);
                G.audio.rewind(this.m_lpDSB[stopCh]);
            }
            this.m_channelBlupi[rank] = channel;
        }

        const pan = (((pos.x * 5000) / LXIMAGE) | 0) - 2500;

        let volumex = 0;
        if (pos.x < 0) volumex = ((pos.x * 2500) / LXIMAGE) | 0;
        if (pos.x > LXIMAGE) volumex = (((LXIMAGE - pos.x) * 2500) / LXIMAGE) | 0;
        if (volumex < -10000) volumex = -10000;

        let volumey = 0;
        if (pos.y < 0) volumey = ((pos.y * 2500) / LYIMAGE) | 0;
        if (pos.y > LYIMAGE) volumey = (((LYIMAGE - pos.y) * 2500) / LYIMAGE) | 0;
        if (volumey < -10000) volumey = -10000;

        const volume = volumex < volumey ? volumex : volumey;
        return this.PlaySoundDS(channel, volume, pan, playFlag);
    }

    Play(channel, x = 0, y = 0) {
        const pan = (((x * 5000) / LXIMAGE) | 0) - 2500;

        let volumex = 0;
        if (x < 0) volumex = ((x * 2500) / LXIMAGE) | 0;
        if (x > LXIMAGE) volumex = (((LXIMAGE - x) * 2500) / LXIMAGE) | 0;
        if (volumex < -10000) volumex = -10000;

        let volumey = 0;
        if (y < 0) volumey = ((y * 2500) / LYIMAGE) | 0;
        if (y > LYIMAGE) volumey = (((LYIMAGE - y) * 2500) / LYIMAGE) | 0;
        if (volumey < -10000) volumey = -10000;

        const volume = volumex < volumey ? volumex : volumey;
        return this.PlaySoundDS(channel, volume, pan);
    }

    // Uses MCI to play a MIDI file; the window procedure is notified when playback is complete.
    /** SB2: music by number: a CD audio track (CDAudio=1) or sound\\musicNNN.blp (MIDI). */
    PlayMusic(hWnd, music) {
        if (this.m_bCDAudio) return this.PlayCDAudio(hWnd, music);
        const lpszMIDIFilename = sprintf('sound\\music%.3d.blp', music - 1);
        if (!this.m_bEnable) return 1;
        if (this.m_midiVolume === 0) return 1;

        InitMidiVolume(this.m_midiVolume);
        this.m_lastMidiVolume = this.m_midiVolume;

        if (!G.music || !G.music.hasSoundfont()) {
            if (!s_musicReported) {
                G.info('No SoundFont loaded: playing without music.');
                s_musicReported = true;
            }
            return 0;
        }
        const data = G.vfs ? G.vfs.read(lpszMIDIFilename) : null;
        if (!data) return 0;
        const device = G.music.play(data);
        if (device === 0) return 0;
        this.m_MidiDeviceID = device;
        s_notifyDevice = device;
        OutputDebug(`MIDI open+play ${lpszMIDIFilename} (device ${device})\n`);
        this.m_music = music;
        return 1;
    }

    /**
     * SB2's CD audio: the player's ripped track music\\trackNN.wav (.ogg, .flac), played once like
     * MCI_PLAY from the track to the next; without it the call fails as without a CD drive.
     */
    PlayCDAudio(hWnd, track) {
        if (!this.m_bEnable) return 1;
        if (this.m_midiVolume === 0) return 1;
        InitMidiVolume(this.m_midiVolume);
        this.m_lastMidiVolume = this.m_midiVolume;
        let name = '', data = null;
        for (const format of ['wav', 'ogg', 'flac']) {
            name = sprintf('music\\track%.2d.', track) + format;
            data = G.vfs ? G.vfs.read(name) : null;
            if (data) break;
        }
        if (!data) {
            if (!s_trackReported) {
                G.info(sprintf('SB2: CD audio needs the ripped track music\\track%.2d.wav (or .ogg, .flac) in the game folder; playing without music.', track));
                s_trackReported = true;
            }
            return 0;
        }
        const device = G.music && G.music.playTrack ? G.music.playTrack(data) : 0;
        if (device === 0) return 0;
        this.m_MidiDeviceID = device;
        s_notifyDevice = device;
        OutputDebug(`CD audio open+play ${name} (device ${device})\n`);
        this.m_music = track;
        return 1;
    }

    SetCDAudio(enabled) { this.m_bCDAudio = enabled; }

    RestartMusic() {
        if (!this.m_bEnable) return 1;
        if (this.m_midiVolume === 0) return 1;
        if (this.m_music === 0) return 0;
        return this.PlayMusic(null, this.m_music);
    }

    // Shuts down the MIDI player.
    SuspendMusic() {
        if (!this.m_bEnable) return;

        if (this.m_nbSuspendSkip !== 0) {
            this.m_nbSuspendSkip--;
            return;
        }

        if (this.m_MidiDeviceID && this.m_midiVolume !== 0) {
            // MCI_CLOSE: a completed play has already posted its notification; a play still
            // running is answered with MCI_NOTIFY_ABORTED.
            OutputDebug(`MIDI close (device ${this.m_MidiDeviceID})\n`);
            PortSoundPoll();
            if (G.music && G.music.stop(this.m_MidiDeviceID) && s_notifyDevice === this.m_MidiDeviceID) {
                PostMessage(null, MM_MCINOTIFY, MCI_NOTIFY_ABORTED, this.m_MidiDeviceID);
            }
            if (s_notifyDevice === this.m_MidiDeviceID) s_notifyDevice = 0;
        }
        this.m_MidiDeviceID = 0;
    }

    StopMusic() {
        this.SuspendMusic();
        this.m_music = 0;
    }

    IsPlayingMusic() { return this.m_music !== 0 ? 1 : 0; }

    AdaptVolumeMusic() {
        if (this.m_midiVolume !== this.m_lastMidiVolume) {
            InitMidiVolume(this.m_midiVolume);
            this.m_lastMidiVolume = this.m_midiVolume;
            this.RestartMusic();
        }
    }

    SetSuspendSkip(nb) { this.m_nbSuspendSkip = nb; }
}
