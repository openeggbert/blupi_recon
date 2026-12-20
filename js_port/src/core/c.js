// C semantics used by the hand-written game modules.
//
// The historical code is 32-bit MSVC C++: int and long are 32 bits, short 16, char is signed
// 8 bits, and there is no floating point in the game logic. JavaScript numbers are doubles, so
// the modules make the C rules explicit where they matter:
//   - integer division truncates toward zero: div(a, b) (or (a / b) | 0 in hot code);
//   - narrowing stores wrap: s8/u8/s16/u16/s32;
//   - struct assignment copies: pt() / rc() for POINT and RECT values;
//   - C strings are JS strings whose char codes are the original bytes (cp1252, 0..255).

export const TRUE = 1;
export const FALSE = 0;
export const NULL = null;

export function s8(v) { return (v << 24) >> 24; }
export function u8(v) { return v & 0xff; }
export function s16(v) { return (v << 16) >> 16; }
export function u16(v) { return v & 0xffff; }
export function s32(v) { return v | 0; }
export function u32(v) { return v >>> 0; }

/** C integer division (truncation toward zero). */
export function div(a, b) { return (a / b) | 0; }
/** C remainder: JavaScript's % already has the sign of the dividend, as in C99 and MSVC. */
export function mod(a, b) { return a % b; }
export function abs(v) { return v < 0 ? -v : v; }

// --- POINT and RECT (Win32 LONG fields) ---------------------------------------------------------

export function POINT(x = 0, y = 0) { return { x, y }; }
export function RECT(left = 0, top = 0, right = 0, bottom = 0) { return { left, top, right, bottom }; }
/** Copy of a POINT (C struct assignment). */
export function pt(p) { return { x: p.x, y: p.y }; }
/** Copy of a RECT (C struct assignment). */
export function rc(r) { return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }
export function setPt(dst, src) { dst.x = src.x; dst.y = src.y; return dst; }
export function setRc(dst, src) { dst.left = src.left; dst.top = src.top; dst.right = src.right; dst.bottom = src.bottom; return dst; }

/** Win32 IsRectEmpty. */
export function IsRectEmpty(r) { return r.left >= r.right || r.top >= r.bottom; }

/** Win32 IntersectRect: writes dst and returns TRUE when the intersection is not empty. */
export function IntersectRect(dst, a, b) {
    const l = Math.max(a.left, b.left), t = Math.max(a.top, b.top);
    const r = Math.min(a.right, b.right), bt = Math.min(a.bottom, b.bottom);
    if (IsRectEmpty(a) || IsRectEmpty(b) || l >= r || t >= bt) {
        dst.left = dst.top = dst.right = dst.bottom = 0;
        return FALSE;
    }
    dst.left = l; dst.top = t; dst.right = r; dst.bottom = bt;
    return TRUE;
}

/** Win32 UnionRect. */
export function UnionRect(dst, a, b) {
    const ea = IsRectEmpty(a), eb = IsRectEmpty(b);
    if (ea && eb) { dst.left = dst.top = dst.right = dst.bottom = 0; return FALSE; }
    if (ea) { setRc(dst, b); return TRUE; }
    if (eb) { setRc(dst, a); return TRUE; }
    const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top);
    const r = Math.max(a.right, b.right), bt = Math.max(a.bottom, b.bottom);
    dst.left = l; dst.top = t; dst.right = r; dst.bottom = bt;
    return TRUE;
}

/** Win32 PtInRect (right and bottom excluded). */
export function PtInRect(r, p) {
    return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom ? TRUE : FALSE;
}

export function MAKELPARAM(lo, hi) { return ((lo & 0xffff) | ((hi & 0xffff) << 16)) | 0; }
export function LOWORD(v) { return v & 0xffff; }
export function HIWORD(v) { return (v >>> 16) & 0xffff; }
/** The (short)LOWORD / (short)HIWORD the window procedure used for mouse coordinates. */
export function GET_X_LPARAM(v) { return s16(v & 0xffff); }
export function GET_Y_LPARAM(v) { return s16((v >>> 16) & 0xffff); }

export function RGB(r, g, b) { return (r & 0xff) | ((g & 0xff) << 8) | ((b & 0xff) << 16); }
export function GetRValue(c) { return c & 0xff; }
export function GetGValue(c) { return (c >> 8) & 0xff; }
export function GetBValue(c) { return (c >> 16) & 0xff; }

// --- C strings as byte strings ---------------------------------------------------------------

/** The C string stored in bytes[offset .. offset+max): up to the first NUL. */
export function cstr(bytes, offset = 0, max = bytes.length - offset) {
    let s = '';
    for (let i = 0; i < max; i++) {
        const b = bytes[offset + i];
        if (b === 0) break;
        s += String.fromCharCode(b);
    }
    return s;
}

/** Stores a C string into a char[size] field: its bytes, a NUL, then the old contents (strcpy). */
export function storeCstr(bytes, offset, size, s) {
    const n = Math.min(s.length, size - 1);
    for (let i = 0; i < n; i++) bytes[offset + i] = s.charCodeAt(i) & 0xff;
    if (n < size) bytes[offset + n] = 0;
}

/** Byte string -> Uint8Array (no terminator). */
export function bytesOf(s) {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
}

/** Uint8Array -> byte string (the whole array, NULs included). */
export function stringOf(bytes, offset = 0, length = bytes.length - offset) {
    let s = '';
    const chunk = 8192;
    for (let i = 0; i < length; i += chunk) {
        s += String.fromCharCode.apply(null, bytes.subarray(offset + i, offset + Math.min(length, i + chunk)));
    }
    return s;
}

/** The signed char at index i of a C string (0 past its end, as the terminator). */
export function charAt(s, i) { return i < s.length ? s8(s.charCodeAt(i)) : 0; }

/** strstr: index of needle in haystack, or -1 (C returns NULL). */
export function strstr(haystack, needle) { return haystack.indexOf(needle); }

/** C atoi on a byte string. */
export function atoi(s) {
    let i = 0, sign = 1, n = 0;
    while (i < s.length && (s[i] === ' ' || s[i] === '\t' || s[i] === '\n' || s[i] === '\r')) i++;
    if (s[i] === '-' || s[i] === '+') { if (s[i] === '-') sign = -1; i++; }
    while (i < s.length && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) { n = n * 10 + (s.charCodeAt(i) - 48); i++; }
    return (sign * n) | 0;
}

/**
 * sprintf with the conversions the game uses: %d %i %u %x %X %c %s %%, flags '-', '0', ' ', '+',
 * width and precision (also '*'), length modifiers ignored.
 */
export function sprintf(format, ...args) {
    let out = '';
    let a = 0;
    for (let i = 0; i < format.length; i++) {
        const ch = format[i];
        if (ch !== '%') { out += ch; continue; }
        i++;
        if (format[i] === '%') { out += '%'; continue; }
        let left = false, zero = false, plus = false, space = false;
        for (;; i++) {
            const f = format[i];
            if (f === '-') left = true;
            else if (f === '0') zero = true;
            else if (f === '+') plus = true;
            else if (f === ' ') space = true;
            else break;
        }
        let width = 0;
        if (format[i] === '*') { width = args[a++] | 0; i++; }
        else while (format[i] >= '0' && format[i] <= '9') width = width * 10 + (format.charCodeAt(i++) - 48);
        let precision = -1;
        if (format[i] === '.') {
            i++;
            precision = 0;
            if (format[i] === '*') { precision = args[a++] | 0; i++; }
            else while (format[i] >= '0' && format[i] <= '9') precision = precision * 10 + (format.charCodeAt(i++) - 48);
        }
        while (format[i] === 'l' || format[i] === 'h') i++;
        const conv = format[i];
        let body;
        let sign = '';
        switch (conv) {
            case 'd': case 'i': {
                const v = args[a++] | 0;
                if (v < 0) sign = '-'; else if (plus) sign = '+'; else if (space) sign = ' ';
                body = String(Math.abs(v));
                if (precision >= 0) body = body.padStart(precision, '0');
                break;
            }
            case 'u': body = String(args[a++] >>> 0); if (precision >= 0) body = body.padStart(precision, '0'); break;
            case 'x': body = (args[a++] >>> 0).toString(16); if (precision >= 0) body = body.padStart(precision, '0'); break;
            case 'X': body = (args[a++] >>> 0).toString(16).toUpperCase(); if (precision >= 0) body = body.padStart(precision, '0'); break;
            case 'c': body = String.fromCharCode(args[a++] & 0xff); break;
            case 's': {
                const v = args[a++];
                body = v == null ? '(null)' : String(v);
                if (precision >= 0) body = body.slice(0, precision);
                break;
            }
            default: body = '%' + (conv ?? ''); break;
        }
        const len = sign.length + body.length;
        if (len >= width) out += sign + body;
        else if (left) out += sign + body + ' '.repeat(width - len);
        else if (zero && conv !== 's' && conv !== 'c' && precision < 0) out += sign + '0'.repeat(width - len) + body;
        else out += ' '.repeat(width - len) + sign + body;
    }
    return out;
}

/** Fills an array-like with a value (memset on a typed array or a plain array). */
export function fill(array, value) {
    for (let i = 0; i < array.length; i++) array[i] = value;
    return array;
}

/** Array of n fresh items from make(i). */
export function array(n, make) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = make(i);
    return out;
}
