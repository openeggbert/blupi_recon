// Language packs (port/docs/LANGUAGES.md): the SDL3 port's format and its language service
// (port/common/platform/language.cpp, port/common/ui/language_service.cpp), for both games.
//
// A pack is UTF-8 text: a header (name, code, game, edition, variant), [chars] entries that
// compose letters in the game's font table (table_char), and [strings] (the original string table,
// answering LoadString). Strings are handed to the game as byte strings in Windows-1252.

const CP1252_80 = [
    0x20AC, 0, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017D, 0,
    0, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0, 0x017E, 0x0178];

// Unaccented letter for U+00C0-U+024F ('.': none).
const BASES =
    'AAAAAA.CEEEEIIII.NOOOOO..UUUUY..aaaaaa.ceeeeiiii.nooooo..uuuuy.yAaAaAaCcCcCcCcDd..EeEeEeEeEeGgGgGgGg' +
    'Hh..IiIiIiIiI...JjKk.LlLlLl....NnNnNn...OoOoOo..RrRrRrSsSsSsSsTtTt..UuUuUuUuUuUuWwYyYZzZzZz.........' +
    '........................Oo.............Uu............................AaIiOoUuUuUuUuUu.AaAa....GgKkOo' +
    'Oo..j...Gg..NnAa....AaAaEeEeIiIiOoOoRrRrUuUuSsTt..Hh......AaEeOoOoOoOoYy............................';

export function cp1252(cp) {
    if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) return cp;
    for (let k = 0; k < 32; k++) if (CP1252_80[k] !== 0 && CP1252_80[k] === cp) return 0x80 + k;
    return -1;
}

export function fromCp1252(byte) {
    if (byte >= 0x80 && byte < 0xa0) return CP1252_80[byte - 0x80] || 0xfffd;
    return byte;
}

/** Byte string (cp1252) -> JS (Unicode) string, for the page and logs. */
export function decodeCp1252(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCodePoint(fromCp1252(bytes.charCodeAt(i) & 0xff));
    return s;
}

/** JS string -> cp1252 byte string ('?' for what cp1252 lacks). */
export function encodeCp1252(text) {
    let s = '';
    for (const ch of text) {
        const c = cp1252(ch.codePointAt(0));
        s += String.fromCharCode(c >= 0 ? c : 0x3f);
    }
    return s;
}

export function baseLetter(cp) {
    if (cp < 0xc0 || cp >= 0xc0 + BASES.length) return 0;
    const b = BASES[cp - 0xc0];
    return b === '.' ? 0 : b.charCodeAt(0);
}

export function accentGlyph(name) {
    if (name === 'acute') return 0x02;
    if (name === 'grave') return 0x03;
    if (name === 'tilde') return 0x7e;
    return -1;
}

const trim = (s) => s.replace(/^[ \t]+/, '').replace(/[ \t\r]+$/, '');

function letterOrGlyph(s) {
    if (s.length >= 2 && s[0] === '#') {
        if (!/^[0-9a-fA-F]+$/.test(s.slice(1))) return null;
        const v = parseInt(s.slice(1), 16);
        if (v < 0 || v > 255) return null;
        return { letter: 0, glyph: v };
    }
    const cps = [...s];
    if (cps.length !== 1) return null;
    return { letter: cps[0].codePointAt(0), glyph: -1 };
}

function offset(s) {
    const comma = s.indexOf(',');
    if (comma < 0) return null;
    const a = trim(s.slice(0, comma)), b = trim(s.slice(comma + 1));
    if (!/^[-+]?\d+$/.test(a) || !/^[-+]?\d+$/.test(b)) return null;
    const x = parseInt(a, 10), y = parseInt(b, 10);
    if (x < -128 || x > 127 || y < -128 || y > 127) return null;
    return [x, y];
}

function parseChar(lhs, rhs) {
    const l = [...lhs];
    if (l.length !== 1) return null;
    const spec = { letter: l[0].codePointAt(0), alias: 0, glyph: -1, base: 0, baseGlyph: -1, accent: -1, ax: 0, ay: 0, bx: 0, by: 0 };
    const plus = rhs.indexOf('+');
    if (plus < 0) {
        const g = letterOrGlyph(rhs);
        if (!g || (g.letter === 0 && g.glyph < 0)) return null;
        spec.alias = g.letter;
        spec.glyph = g.glyph;
        return spec;
    }
    const b = letterOrGlyph(trim(rhs.slice(0, plus)));
    if (!b) return null;
    spec.base = b.letter;
    spec.baseGlyph = b.glyph;
    let rest = trim(rhs.slice(plus + 1));
    const at = rest.indexOf('@');
    if (at < 0) return null;
    const accent = trim(rest.slice(0, at));
    spec.accent = accentGlyph(accent);
    if (spec.accent < 0) {
        const g = letterOrGlyph(accent);
        if (!g || g.glyph < 0) return null;
        spec.accent = g.glyph;
    }
    rest = trim(rest.slice(at + 1));
    const baseAt = rest.indexOf('base');
    const o = offset(trim(baseAt < 0 ? rest : rest.slice(0, baseAt)));
    if (!o) return null;
    [spec.ax, spec.ay] = o;
    if (baseAt >= 0) {
        const bb = trim(rest.slice(baseAt + 4));
        if (!bb.length || bb[0] !== '@') return null;
        const bo = offset(trim(bb.slice(1)));
        if (!bo) return null;
        [spec.bx, spec.by] = bo;
    }
    return spec;
}

function unescape(raw) {
    let s = raw;
    if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') s = s.slice(1, -1);
    let out = '';
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '\\' && i + 1 < s.length) {
            const e = s[++i];
            if (e === 'n') out += '\n';
            else if (e === '\\') out += '\\';
            else out += '\\' + e;
            continue;
        }
        out += s[i];
    }
    return out;
}

/** Parses a pack (a JS string decoded from UTF-8). Returns {pack, ok}. */
export function parsePack(text, source) {
    const pack = { source, name: '', code: '', game: '', edition: '', variant: '', chars: [], strings: new Map(), problems: [] };
    let section = 'header';
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const lines = text.split('\n');
    lines.forEach((raw, index) => {
        const lineNo = index + 1;
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        const t = trim(line);
        if (!t.length || t[0] === '#') return;
        if (t[0] === '[') {
            if (t === '[chars]') section = 'chars';
            else if (t === '[strings]') section = 'strings';
            else pack.problems.push(`line ${lineNo}: unknown section ${t}`);
            return;
        }
        const eq = line.indexOf('=');
        if (eq < 0) { pack.problems.push(`line ${lineNo}: no '='`); return; }
        const key = trim(line.slice(0, eq));
        if (section === 'header') {
            const value = trim(line.slice(eq + 1));
            if (['name', 'code', 'game', 'edition', 'variant'].includes(key)) pack[key] = value;
            else pack.problems.push(`line ${lineNo}: unknown key ${key}`);
        } else if (section === 'chars') {
            const spec = parseChar(key, trim(line.slice(eq + 1)));
            if (spec) pack.chars.push(spec);
            else pack.problems.push(`line ${lineNo}: bad character entry`);
        } else {
            if (!/^\d+$/.test(key)) { pack.problems.push(`line ${lineNo}: bad string id ${key}`); return; }
            let start = eq + 1;
            if (start < line.length && line[start] === ' ') start++;
            pack.strings.set(parseInt(key, 10), unescape(line.slice(start)));
        }
    });
    if (!pack.code || !pack.game) {
        pack.problems.push('missing code or game');
        return { pack, ok: false };
    }
    if (!pack.name) pack.name = pack.code;
    if (!pack.variant) pack.variant = pack.code;
    return { pack, ok: true };
}

const CHAR_BYTES = 6;
const BLANK = [1, 0, 0, -1, 0, 0];   // a code the font does not draw

/**
 * The language service of one game. catalog: {game, defaultVariant, blupiEnglish, germanLayout,
 * builds: [{hash, size, edition, code}], titles: [{hash, edition, version, credit}],
 * forcedEdition}. tableChar: the game's table_char (Int8Array, changed in place).
 */
export class LanguageService {
    constructor(catalog, tableChar) {
        this.catalog = catalog;
        this.tableChar = tableChar;
        this.original = new Int8Array(tableChar);
        this.edition = 'blupi';
        this.installed = '';
        this.packs = [];
        this.current = -1;
        this.fallback = -1;
        this.text = new Map();
        this.fallbackText = new Map();
        this.encodeMap = new Map();
        this.variant = catalog.defaultVariant;
        this.log = () => {};
    }

    /**
     * builtins: [{file, text}]; userPacks: [{file, text}] (the player's languages\*.txt).
     * edition / installedCode come from identification. wanted: a pack code or ''.
     */
    init({ edition, installedCode, builtins, userPacks = [], wanted = '' }) {
        this.edition = edition || 'blupi';
        this.installed = installedCode || '';
        this.packs = [];
        for (const b of builtins) {
            const { pack, ok } = parsePack(b.text, 'built-in ' + b.file);
            if (ok && pack.game === this.catalog.game && pack.edition === this.edition) this.packs.push(pack);
        }
        for (const u of userPacks) {
            const { pack, ok } = parsePack(u.text, u.file);
            for (const p of pack.problems) this.log(`language ${u.file}: ${p}`);
            if (!ok || pack.game !== this.catalog.game || (pack.edition && pack.edition !== this.edition)) continue;
            const same = this.find(pack.code);
            if (same >= 0) this.packs[same] = pack;
            else this.packs.push(pack);
        }
        this.fallback = this.find(this.edition === 'eggbert' ? 'en' : this.catalog.blupiEnglish);
        let pick = wanted ? this.find(wanted) : -1;
        if (pick < 0 && this.installed) pick = this.find(this.installed);
        if (pick < 0) pick = this.fallback;
        if (pick < 0 && this.packs.length) pick = 0;
        this.select(pick);
    }

    find(code) { return this.packs.findIndex((p) => p.code === code); }

    select(index) {
        if (index < 0 || index >= this.packs.length) return false;
        this.current = index;
        const pack = this.packs[index];
        this.applyChars(pack);
        this.text = this.encodeAll(pack, true);
        this.fallbackText = new Map();
        if (this.fallback >= 0 && this.fallback !== index) this.fallbackText = this.encodeAll(this.packs[this.fallback], false);
        this.variant = pack.variant;
        for (const p of pack.problems) this.log(`language ${pack.source}: ${p}`);
        pack.problems = [];
        return true;
    }

    applyChars(pack) {
        const tc = this.tableChar;
        tc.set(this.original);
        this.encodeMap = new Map();
        const used = new Set();
        for (const s of pack.strings.values()) for (const ch of s) { const c = cp1252(ch.codePointAt(0)); if (c >= 0) used.add(c); }
        const codeOf = (letter) => (this.encodeMap.has(letter) ? this.encodeMap.get(letter) : cp1252(letter));
        const isBlank = (table, c) => BLANK.every((v, k) => table[c * CHAR_BYTES + k] === v);
        for (const spec of pack.chars) {
            let code = cp1252(spec.letter);
            if (code < 0) {
                for (let c = 0x80; c < 0x100 && code < 0; c++) {
                    if (isBlank(this.original, c) && !used.has(c)) { code = c; used.add(c); }
                }
            }
            if (code < 0x20) { pack.problems.push('no free code for ' + String.fromCodePoint(spec.letter)); continue; }
            let entry;
            if (spec.alias !== 0 || (spec.glyph >= 0 && spec.base === 0 && spec.baseGlyph < 0 && spec.accent < 0)) {
                if (spec.glyph >= 0) {
                    entry = BLANK.slice();
                    entry[0] = spec.glyph;
                } else {
                    const other = codeOf(spec.alias);
                    if (other < 0) { pack.problems.push('unknown letter in the entry for ' + String.fromCodePoint(spec.letter)); continue; }
                    entry = Array.from(tc.subarray(other * CHAR_BYTES, other * CHAR_BYTES + CHAR_BYTES));
                }
            } else {
                let baseRank = spec.baseGlyph;
                if (baseRank < 0) {
                    const b = codeOf(spec.base);
                    if (b < 0) { pack.problems.push('unknown base letter in the entry for ' + String.fromCodePoint(spec.letter)); continue; }
                    baseRank = tc[b * CHAR_BYTES] & 0xff;
                }
                entry = [baseRank, spec.bx, spec.by, spec.accent, spec.ax, spec.ay];
            }
            for (let k = 0; k < CHAR_BYTES; k++) tc[code * CHAR_BYTES + k] = entry[k];
            this.encodeMap.set(spec.letter, code);
        }
    }

    drawable(code) {
        return code < 0x20 || !BLANK.every((v, k) => this.tableChar[code * CHAR_BYTES + k] === v);
    }

    encode(text, pack, builtIn, reported) {
        let out = '';
        for (const ch of text) {
            const cp = ch.codePointAt(0);
            if (this.encodeMap.has(cp)) { out += String.fromCharCode(this.encodeMap.get(cp)); continue; }
            const c = cp1252(cp);
            if (c >= 0 && (builtIn || this.drawable(c))) { out += String.fromCharCode(c); continue; }
            const b = baseLetter(cp);
            const ok = b !== 0 || c >= 0;
            out += String.fromCharCode(b !== 0 ? b : c >= 0 ? c : 0x3f);
            if (pack && reported && !reported.has(cp)) {
                reported.add(cp);
                pack.problems.push((ok ? 'drawn as its base letter: ' : 'no way to draw: ') + String.fromCodePoint(cp));
            }
        }
        return out;
    }

    encodeAll(pack, report) {
        const out = new Map();
        const reported = new Set();
        const builtIn = pack.source.startsWith('built-in ');
        for (const [id, s] of pack.strings) out.set(id, this.encode(s, report ? pack : null, builtIn, reported));
        return out;
    }

    /** LoadString's text (a cp1252 byte string), or null. */
    string(id) {
        if (this.text.has(id)) return this.text.get(id);
        if (this.fallbackText.has(id)) return this.fallbackText.get(id);
        return null;
    }

    /** A port text (ids 9000+), or the English default. */
    portText(id, english) { return this.string(id) ?? english; }

    languageDe() { return this.catalog.germanLayout && this.variant === 'de' ? 1 : 0; }

    versionText() {
        const t = this.catalog.titles.find((x) => x.edition === this.edition) || this.catalog.titles[0];
        return t.version;
    }

    credit() {
        const t = this.catalog.titles.find((x) => x.edition === this.edition) || this.catalog.titles[0];
        return t.credit;
    }

    codes() { return this.packs.map((p) => ({ code: p.code, name: p.name })); }
    currentCode() { return this.current >= 0 ? this.packs[this.current].code : ''; }
}
