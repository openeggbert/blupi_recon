// FNV-1a 64, the hash of the SDL3 port's traces (state and screen hashes) and of its language and
// edition catalogue. 64-bit arithmetic in two 32-bit halves: the prime is 2^40 + 0x1b3, so
//   (hi*2^32 + lo) * prime  mod 2^64  =  lo*0x1b3 + ((hi*0x1b3 + lo*2^8) mod 2^32) * 2^32.

// The SDL3 port's trace hashes, screen hash and multiplayer content fingerprint start from
// 1469598103934665603 (0x14650fb0739d0383: the standard basis 14695981039346656037 without its last
// digit); its language catalogue uses the standard basis. Both are kept, so the hashes compare.
export const FNV_STANDARD = [0xcbf29ce4, 0x84222325];
export const FNV_PORT = [0x14650fb0, 0x739d0383];

export class Fnv64 {
    constructor(basis = FNV_STANDARD) {
        this.hi = basis[0] >>> 0;
        this.lo = basis[1] >>> 0;
    }

    byte(b) {
        const lo = (this.lo ^ (b & 0xff)) >>> 0;
        const p = lo * 0x1b3;
        const carry = Math.floor(p / 4294967296);
        this.lo = p >>> 0;
        this.hi = (Math.imul(this.hi, 0x1b3) + carry + (lo << 8)) >>> 0;
    }

    bytes(array, offset = 0, length = array.length - offset) {
        let hi = this.hi, lo = this.lo;
        for (let i = 0; i < length; i++) {
            lo = (lo ^ array[offset + i]) >>> 0;
            const p = lo * 0x1b3;
            const carry = Math.floor(p / 4294967296);
            hi = (Math.imul(hi, 0x1b3) + carry + (lo << 8)) >>> 0;
            lo = p >>> 0;
        }
        this.hi = hi;
        this.lo = lo;
    }

    /** A 32-bit little-endian value. */
    u32(v) { this.byte(v); this.byte(v >>> 8); this.byte(v >>> 16); this.byte(v >>> 24); }

    /** A size_t (64-bit, little-endian) as the port's Hash::pod(size_t) on x86-64. */
    size(n) { this.u32(n >>> 0); this.u32(Math.floor(n / 4294967296)); }

    hex() { return this.hi.toString(16).padStart(8, '0') + this.lo.toString(16).padStart(8, '0'); }
}

export function fnv64Hex(bytes, basis = FNV_STANDARD) {
    const h = new Fnv64(basis);
    h.bytes(bytes);
    return h.hex();
}
