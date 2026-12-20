// Text drawing with the game's bitmap fonts (src/text.cpp).
//
// Texts are byte strings (cp1252). table_char (src/texttables.h, 6 signed bytes a code: glyph,
// dx, dy, accent glyph or -1, accent dx, accent dy) is font data that the language service
// changes when a pack has [chars] entries (port/common/ui/language_service.cpp).

import { s8 } from '../../core/c.js';
// @imports-begin
import {
    CHLITTLE, CHTEXT, DIMLITTLEY, DIMTEXTY, FONTLITTLE,
} from './generated/constants.js';
import {
    table_char,
} from './generated/tables.js';
// @imports-end

// Retourne l'offset pour un caractère donné.
const table_accents = [0xFC, 0xE0, 0xE2, 0xE9, 0xE8, 0xEB, 0xEA, 0xEF, 0xEE, 0xF4, 0xF9, 0xFB, 0xE4, 0xF6, 0xE7];

export function GetOffset(c) {
    c = s8(c);
    for (let i = 0; i < 15; i++) {
        if ((c & 0xff) === table_accents[i]) return 15 + i;
    }
    if (c < 0 || c > 128) return 1;   // carré
    return c;
}

// LANGUAGE_ES is set in the port (port/games/sb1/game/port_switches.h): only Spanish text uses
// glyph 5 (the inverted exclamation mark), so every language draws it 5 pixels wide.
const table_width = new Uint8Array([
    9, 10, 10, 10, 10, 5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 8,
    9, 9, 8, 8, 8, 8, 5, 5, 8, 8, 8, 9, 8, 8, 10, 10,
    5, 6, 9, 13, 11, 12, 12, 6, 6, 6, 12, 12, 5, 9, 6, 9,
    8, 8, 9, 9, 8, 9, 8, 8, 9, 9, 6, 6, 8, 9, 8, 11,
    12, 8, 9, 9, 9, 8, 8, 8, 9, 4, 8, 9, 8, 10, 9, 9,
    8, 9, 8, 9, 10, 8, 9, 11, 9, 8, 10, 7, 10, 7, 13, 13,
    9, 9, 8, 8, 8, 8, 6, 8, 8, 4, 6, 8, 4, 12, 8, 8,
    8, 8, 7, 6, 7, 8, 8, 10, 8, 8, 7, 6, 2, 6, 10, 0,
]);

const table_width_little = new Uint8Array([
    6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 6, 6, 7,
    6, 6, 6, 6, 6, 6, 3, 3, 6, 6, 6, 6, 6, 6, 5, 5,
    3, 3, 5, 8, 5, 11, 9, 3, 4, 4, 6, 6, 3, 4, 3, 6,
    5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 3, 3, 7, 6, 7, 6,
    9, 8, 6, 7, 7, 5, 5, 8, 7, 2, 4, 7, 5, 10, 7, 8,
    6, 8, 7, 6, 6, 6, 8, 12, 7, 6, 6, 3, 5, 3, 6, 8,
    4, 6, 6, 6, 6, 6, 4, 6, 6, 2, 3, 5, 2, 10, 6, 6,
    6, 6, 3, 5, 3, 6, 6, 8, 6, 6, 5, 4, 6, 4, 7, 0,
]);

// Retourne la longueur d'un caractère.
export function GetCharWidth(c, font) {
    if (font === FONTLITTLE) return table_width_little[table_char[(c & 0xff) * 6]];
    return table_width[table_char[(c & 0xff) * 6]] - 1;
}

export function DrawCharSingle(pPixmap, pos, rank, font) {
    if (font === FONTLITTLE) {
        pPixmap.DrawIcon(-1, CHLITTLE, rank, pos, 0, 0);
        return;
    }
    pPixmap.DrawIcon(-1, CHTEXT, rank + font * 128, pos, 0, 0);
}

/** pos is updated in place (POINT* in C). */
export function DrawChar(pPixmap, pos, c, font) {
    const index = c & 0xff;
    const pos0 = { x: table_char[index * 6 + 1] + pos.x, y: table_char[index * 6 + 2] + pos.y };
    DrawCharSingle(pPixmap, pos0, table_char[index * 6], font);
    const rank = table_char[index * 6 + 3];
    if (rank !== -1) {
        const pos1 = { x: table_char[index * 6 + 4] + pos.x, y: table_char[index * 6 + 5] + pos.y };
        DrawCharSingle(pPixmap, pos1, rank, font);
    }
    pos.x += GetCharWidth(c, font);
}

export function DrawTextLeft(pPixmap, pos, pText, font) {
    DrawText(pPixmap, pos, pText, font);
}

// Affiche un texte.
export function DrawText(pPixmap, pos, pText, font = 0) {
    const p = { x: pos.x, y: pos.y };
    for (let i = 0; i < pText.length; i++) {
        const c = pText.charCodeAt(i);
        if (c === 0) break;
        DrawChar(pPixmap, p, c, font);
    }
}

// Affiche un texte penché.
export function DrawTextPente(pPixmap, pos, pText, pente, font = 0) {
    const p = { x: pos.x, y: pos.y };
    const start = p.y;
    let rel = 0;
    for (let i = 0; i < pText.length; i++) {
        const c = pText.charCodeAt(i);
        if (c === 0) break;
        let rank = GetOffset(c);
        rank += 128 * font;
        pPixmap.DrawIcon(-1, CHTEXT, rank, p);

        const lg = GetCharWidth(c, font);
        rel += lg;
        p.x += lg;
        p.y = start + ((rel / pente) | 0);
    }
}

// Splits a text at '\r'/'\n' as the historical loops do (a line, then one '\r' and one '\n'
// skipped). Lines are truncated at their NUL.
function lines(pText) {
    const out = [];
    let i = 0;
    const n = pText.indexOf('\0') >= 0 ? pText.indexOf('\0') : pText.length;
    while (i < n) {
        let line = '';
        while (i < n && pText[i] !== '\r' && pText[i] !== '\n') line += pText[i++];
        if (pText[i] === '\r') i++;   // saute '\r'
        if (pText[i] === '\n') i++;   // saute '\n'
        out.push(line);
    }
    return out;
}

// Affiche un pavé de texte.
// Une ligne vide est affichée avec un demi interligne !
// Si part != -1, n'affiche que les lignes qui commencent par "n|", avec n=part.
export function DrawTextRect(pPixmap, pos, pText, pente, font = 0, part = -1) {
    const p = { x: pos.x, y: pos.y };
    const itl = font === FONTLITTLE ? DIMLITTLEY : DIMTEXTY;

    for (const text of lines(pText)) {
        let dest = text;
        if (text.length > 0 && text[1] === '|') {   // commence par "n|" ?
            if (part !== -1 && part !== text.charCodeAt(0) - 48) continue;
            dest = text.slice(2);   // saute "n|"
        } else {
            if (part !== -1) continue;
        }

        if (pente === 0) DrawText(pPixmap, p, dest, font);
        else DrawTextPente(pPixmap, p, dest, pente, font);

        if (dest.length === 0) p.y += (itl / 2) | 0;   // ligne vide: descend de 1/2 ligne
        else p.y += itl;                                // passe à la ligne suivante
    }
}

// Affiche un texte centré pouvant éventuellement contenir plusieurs lignes séparées par des '\n'.
export function DrawTextCenter(pPixmap, pos, pText, font = 0) {
    const p = { x: pos.x, y: pos.y };
    const itl = font === FONTLITTLE ? DIMLITTLEY : DIMTEXTY;

    for (const text of lines(pText)) {
        // GetTextWidth with its default font, as the original calls it.
        const start = { x: p.x - ((GetTextWidth(text) / 2) | 0), y: p.y };
        DrawText(pPixmap, start, text, font);

        if (text.length === 0) p.y += (itl / 2) | 0;
        else p.y += itl;
    }
}

// Retourne la hauteur d'un texte.
export function GetTextHeight(pText, font = 0, part = -1) {
    const itl = font === FONTLITTLE ? DIMLITTLEY : DIMTEXTY;
    let h = 0;

    for (const text of lines(pText)) {
        let dest = text;
        if (text.length > 0 && text[1] === '|') {
            if (part !== -1 && part !== text.charCodeAt(0) - 48) continue;
            dest = text.slice(2);
        } else {
            if (part !== -1) continue;
        }
        if (dest.length === 0) h += (itl / 2) | 0;
        else h += itl;
    }
    return h;
}

// Retourne la longueur d'un texte.
export function GetTextWidth(pText, font = 0) {
    let width = 0;
    for (let i = 0; i < pText.length; i++) {
        const c = pText.charCodeAt(i);
        if (c === 0) break;
        width += GetCharWidth(c, font);
    }
    return width;
}
