// CMovie, as the SDL3 port replaces src/movie.cpp (port/games/sb1/game/movie.cpp): AVI playback is
// not implemented. CMovie reports itself disabled, as the original did without the MCI AVI driver,
// and CEvent::StartMovie skips the movie. The movies stayed on the CD and are not imported.

import { G } from './globals.js';

let reported = false;

export class CMovie {
    constructor() {
        this.m_bEnable = 0;
        this.m_fPlaying = 0;
        this.m_fMovieOpen = 0;
    }

    Create() {
        if (!reported) {
            G.info('AVI movies unavailable; continuing without movie playback.');
            reported = true;
        }
        this.m_bEnable = 0;
        return 0;
    }

    GetEnable() { return this.m_bEnable; }
    IsExist(pFilename) { return 0; }
    Play(hWnd, rect, pFilename) { return 0; }
    Stop(hWnd) {}
}
