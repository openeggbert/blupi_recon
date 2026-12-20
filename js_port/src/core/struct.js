// Structs with the exact memory layout of the 32-bit MSVC build.
//
// The game writes several structs to files as raw memory (saved games, missions, demos, player
// info) and sends others over the network; the SDL3 port hashes members as raw bytes for its
// traces. Those structs are therefore backed by bytes here: each field is an accessor on a
// DataView, so stores wrap like C (a short stays a short), fwrite/fread are byte copies, and the
// trace hash sees the same bytes. Natural alignment as MSVC's default /Zp8 packing gives for these
// types (char 1, short 2, int/LONG 4; a struct aligns to its largest member).
//
// Field spec: [name, type] or [name, type, count]
//   name   'a' or 'a|b|c' (union aliases at one offset)
//   type   'i8' 'u8' 'i16' 'u16' 'i32' 'u32' | 'str' (char array read/written as a C string) |
//          another struct type
//   count  n or [n, m] (row-major, like C): a typed-array view for scalars, an array of instances
//          for structs, the array size for 'str'
// A field spec {union: [[name, type, count], ...]} places alternatives at one offset.

const SCALAR = {
    i8: { size: 1, get: 'getInt8', set: 'setInt8', view: Int8Array },
    u8: { size: 1, get: 'getUint8', set: 'setUint8', view: Uint8Array },
    i16: { size: 2, get: 'getInt16', set: 'setInt16', view: Int16Array },
    u16: { size: 2, get: 'getUint16', set: 'setUint16', view: Uint16Array },
    i32: { size: 4, get: 'getInt32', set: 'setInt32', view: Int32Array },
    u32: { size: 4, get: 'getUint32', set: 'setUint32', view: Uint32Array },
};

function countOf(count) {
    if (count === undefined) return 1;
    if (Array.isArray(count)) return count.reduce((a, b) => a * b, 1);
    return count;
}

function layoutOf(type) {
    if (typeof type === 'string') {
        if (type === 'str') return { size: 1, align: 1 };
        return { size: SCALAR[type].size, align: SCALAR[type].size };
    }
    return { size: type.size, align: type.align };
}

export function defineStruct(name, specs) {
    const fields = [];
    let offset = 0;
    let align = 1;

    function place(spec, at) {
        const [names, type, count] = spec;
        const { size, align: a } = layoutOf(type);
        let off = at === undefined ? offset : at;
        off = Math.ceil(off / a) * a;
        align = Math.max(align, a);
        const n = countOf(count);
        const field = { names: names.split('|'), type, count, n, offset: off, size: size * n };
        fields.push(field);
        return off + size * n;
    }

    for (const spec of specs) {
        if (spec.union) {
            let maxAlign = 1;
            for (const alt of spec.union) maxAlign = Math.max(maxAlign, layoutOf(alt[1]).align);
            const start = Math.ceil(offset / maxAlign) * maxAlign;
            let end = start;
            for (const alt of spec.union) end = Math.max(end, place(alt, start));
            offset = end;
        } else {
            offset = place(spec);
        }
    }
    const size = Math.ceil(offset / align) * align;

    class Struct {
        constructor(buffer, byteOffset = 0) {
            if (buffer === undefined) buffer = new ArrayBuffer(size);
            this.$buffer = buffer;
            this.$offset = byteOffset;
            this.$view = new DataView(buffer, byteOffset, size);
            this.$cache = null;
        }
        /** The struct's bytes (a live view). */
        bytes() { return new Uint8Array(this.$buffer, this.$offset, size); }
        /** C assignment from another instance of the same struct (a byte copy). */
        copyFrom(other) { this.bytes().set(other.bytes()); return this; }
        /** memset(0). */
        clear() { this.bytes().fill(0); return this; }
        /** A new instance with the same bytes. */
        clone() { return new Struct().copyFrom(this); }
        $sub(key, make) {
            if (this.$cache === null) this.$cache = new Map();
            let v = this.$cache.get(key);
            if (v === undefined) { v = make(); this.$cache.set(key, v); }
            return v;
        }
    }
    Object.defineProperty(Struct, 'name', { value: name });
    Struct.size = size;
    Struct.align = align;
    Struct.fields = fields;

    for (const f of fields) {
        for (const fieldName of f.names) {
            let desc;
            if (typeof f.type === 'string' && f.type === 'str') {
                desc = {
                    get() {
                        const b = new Uint8Array(this.$buffer, this.$offset + f.offset, f.n);
                        let s = '';
                        for (let i = 0; i < f.n && b[i] !== 0; i++) s += String.fromCharCode(b[i]);
                        return s;
                    },
                    set(s) {
                        const b = new Uint8Array(this.$buffer, this.$offset + f.offset, f.n);
                        const n = Math.min(s.length, f.n - 1);
                        for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i) & 0xff;
                        b[n] = 0;
                    },
                };
            } else if (typeof f.type === 'string' && f.count === undefined) {
                const sc = SCALAR[f.type];
                const getter = DataView.prototype[sc.get], setter = DataView.prototype[sc.set];
                desc = {
                    get() { return getter.call(this.$view, f.offset, true); },
                    set(v) { setter.call(this.$view, f.offset, v, true); },
                };
            } else if (typeof f.type === 'string') {
                const sc = SCALAR[f.type];
                desc = {
                    get() { return this.$sub(f.offset, () => new sc.view(this.$buffer, this.$offset + f.offset, f.n)); },
                    set(v) { const a = this[fieldName]; for (let i = 0; i < f.n; i++) a[i] = v[i]; },
                };
            } else if (f.count === undefined) {
                const T = f.type;
                desc = {
                    get() { return this.$sub(f.offset, () => new T(this.$buffer, this.$offset + f.offset)); },
                    set(v) {
                        const s = this[fieldName];
                        if (v instanceof T) s.copyFrom(v);
                        else for (const k of Object.keys(v)) s[k] = v[k];
                    },
                };
            } else {
                const T = f.type;
                desc = {
                    get() {
                        return this.$sub(f.offset, () => {
                            const a = new Array(f.n);
                            for (let i = 0; i < f.n; i++) a[i] = new T(this.$buffer, this.$offset + f.offset + i * T.size);
                            return a;
                        });
                    },
                };
            }
            Object.defineProperty(Struct.prototype, fieldName, { ...desc, enumerable: true, configurable: false });
        }
    }

    /** n instances in one contiguous buffer (a C array of structs); .bytes() views all of them. */
    Struct.array = function (n) {
        const buffer = new ArrayBuffer(size * n);
        const a = new Array(n);
        for (let i = 0; i < n; i++) a[i] = new Struct(buffer, i * size);
        a.bytes = () => new Uint8Array(buffer);
        return a;
    };
    return Struct;
}

/** Plain-object copy of every scalar field (for logs and tests). */
export function toObject(s) {
    const out = {};
    for (const f of s.constructor.fields) {
        const v = s[f.names[0]];
        if (typeof f.type === 'string') out[f.names[0]] = ArrayBuffer.isView(v) ? Array.from(v) : v;
        else if (Array.isArray(v)) out[f.names[0]] = v.map(toObject);
        else out[f.names[0]] = toObject(v);
    }
    return out;
}

/** Win32 POINT as stored inside file and network structs. */
export const SPOINT = defineStruct('POINT', [['x', 'i32'], ['y', 'i32']]);
