// Windows BMP decoder for the game's images (.blp files are BMPs), as the SDL3 port reads them
// (port/common/render/bmp.cpp): uncompressed 8 bpp with a colour table, or 24 bpp.
// Rows are returned top-down.

function u32(d, o) { return (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0; }
function i32(d, o) { return d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24); }
function u16(d, o) { return d[o] | (d[o + 1] << 8); }

/**
 * Returns {width, height, bpp, palette (Uint8Array 768, r,g,b), paletteSize, indices (8 bpp)
 * or rgb (Uint8Array width*height*3)} or null.
 */
export function decodeBmp(data) {
    if (data.length < 54 || data[0] !== 0x42 || data[1] !== 0x4d) return null;
    const pixelOffset = u32(data, 10);
    const headerSize = u32(data, 14);
    const width = i32(data, 18);
    let height = i32(data, 22);
    const bpp = u16(data, 28);
    const compression = u32(data, 30);
    const colorsUsed = u32(data, 46);
    if (compression !== 0 || width <= 0 || height === 0 || (bpp !== 8 && bpp !== 24)) return null;
    const topDown = height < 0;
    if (topDown) height = -height;
    const stride = ((width * bpp) / 8 + 3) & ~3;
    if (pixelOffset + stride * height > data.length) return null;

    const out = { width, height, bpp, palette: new Uint8Array(768), paletteSize: 0, indices: null, rgb: null };
    if (bpp === 8) {
        out.paletteSize = colorsUsed ? colorsUsed : 256;
        if (out.paletteSize > 256) return null;
        const table = 14 + headerSize;
        if (table + out.paletteSize * 4 > data.length) return null;
        for (let i = 0; i < out.paletteSize; i++) {
            out.palette[i * 3] = data[table + i * 4 + 2];
            out.palette[i * 3 + 1] = data[table + i * 4 + 1];
            out.palette[i * 3 + 2] = data[table + i * 4];
        }
        out.indices = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) {
            const row = topDown ? y : height - 1 - y;
            out.indices.set(data.subarray(pixelOffset + stride * row, pixelOffset + stride * row + width), y * width);
        }
    } else {
        out.rgb = new Uint8Array(width * height * 3);
        for (let y = 0; y < height; y++) {
            const row = topDown ? y : height - 1 - y;
            let p = pixelOffset + stride * row, o = y * width * 3;
            for (let x = 0; x < width; x++, p += 3, o += 3) {
                out.rgb[o] = data[p + 2];
                out.rgb[o + 1] = data[p + 1];
                out.rgb[o + 2] = data[p];
            }
        }
    }
    return out;
}

/** Encodes RGBA (Uint8ClampedArray or Uint8Array, 4 bytes a pixel) as a 24-bit BMP. */
export function encodeBmp24(rgba, width, height) {
    const stride = (width * 3 + 3) & ~3;
    const size = 54 + stride * height;
    const out = new Uint8Array(size);
    const dv = new DataView(out.buffer);
    out[0] = 0x42; out[1] = 0x4d;
    dv.setUint32(2, size, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, width, true);
    dv.setInt32(22, height, true);
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    dv.setUint32(34, stride * height, true);
    for (let y = 0; y < height; y++) {
        let o = 54 + (height - 1 - y) * stride, s = y * width * 4;
        for (let x = 0; x < width; x++, s += 4, o += 3) {
            out[o] = rgba[s + 2];
            out[o + 1] = rgba[s + 1];
            out[o + 2] = rgba[s];
        }
    }
    return out;
}
