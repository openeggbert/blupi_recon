// The Microsoft C runtime generator the original executables were linked with (VC5 LIBC), as the
// SDL3 port's compat layer reproduces it (port/common/compat/src/win32.cpp), so demos, level
// generation and every random choice replay identically.

let seed = 1;

export function srand(value) { seed = value >>> 0; }

export function rand() {
    seed = (Math.imul(seed, 214013) + 2531011) >>> 0;
    return (seed >>> 16) & 0x7fff;
}

/** The generator's state (hashed first by the trace hash). */
export function randState() { return seed; }
export function setRandState(value) { seed = value >>> 0; }
