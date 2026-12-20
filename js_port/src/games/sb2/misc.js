// src/misc.cpp as the SDL3 port replaces it (port/games/sb1/game/misc.cpp): InitRandom, Random,
// ConvLongToPos and AddCDPath keep their historical bodies; LoadString reads the language pack,
// ChangeSprite only matters for the Windows cursors (MouseType 2 and 3), AddUserPath leaves the
// name relative (the file system writes it to the user root).

import { LOWORD, HIWORD } from '../../core/c.js';
import { rand, srand } from '../../core/rand.js';
import { G } from './globals.js';
// @imports-begin
import {
    MOUSETYPEGRA,
} from './generated/constants.js';
// @imports-end

export function InitHInstance(hInstance) {}

export function OutputDebug(pMessage) { G.log(pMessage); }

/** LoadString: the text (a byte string), cut to lgBuffer-1 bytes; '' when the id has none. */
export function LoadString(nID, lgBuffer = 100) {
    if (lgBuffer <= 0) return '';
    const text = G.language ? G.language.string(nID) : null;
    if (text === null) return '';
    let s = text;
    const nul = s.indexOf('\0');
    if (nul >= 0) s = s.slice(0, nul);
    return s.length > lgBuffer - 1 ? s.slice(0, lgBuffer - 1) : s;
}

// Change le lutin de la souris.
export function ChangeSprite(sprite) {
    if (G.g_mouseType !== MOUSETYPEGRA && G.g_lastSprite !== sprite) {
        if (G.host && G.host.setCursor) G.host.setCursor(sprite);
        G.g_lastSprite = sprite;
    }
}

// Conversion de la position de la souris.
export function ConvLongToPos(lParam) {
    return { x: LOWORD(lParam), y: HIWORD(lParam) };
}

// Réinitialise le générateur aléatoire.
export function InitRandom() { srand(1); }

// Retourne un nombre aléatoire compris entre deux bornes (inclues).
export function Random(min, max) {
    const n = rand();
    return (min + (n % (max - min + 1))) | 0;
}

// Port: game paths are relative to the game root; nothing to prepend.
export function GetCurrentDir() { return ''; }

// Ajoute le chemin permettant de lire un fichier sur le CD-Rom (g_CDPath stays empty).
export function AddCDPath(pFilename) {
    if (G.g_CDPath === '') return pFilename;
    if (pFilename.startsWith('data\\') || pFilename.startsWith('image\\') || pFilename.startsWith('image08\\') ||
        pFilename.startsWith('image16\\') || pFilename.startsWith('movie\\')) {
        return G.g_CDPath + '..\\' + pFilename;
    }
    return G.g_CDPath + pFilename;
}

// Port: writes land in the user root, reads fall back to the game data; the name stays as is.
export function AddUserPath(pFilename) { return pFilename; }

export function TraceErrorDD(hErr, sFile, nLine) {
    OutputDebug(`DirectDraw-equivalent error ${hErr} in file ${sFile} at line ${nLine}\n`);
}

export function TraceErrorDS(hErr, sFile, nLine) {
    OutputDebug(`DirectSound-equivalent error ${hErr} in file ${sFile} at line ${nLine}\n`);
}
