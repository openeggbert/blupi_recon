#!/usr/bin/env python3
"""Makes a film of random commands, to compare two decoders:
random_film.py video1|video1_8|rle|cinepak|cinepak_8 <seed> <file.avi>"""
import random
import struct
import sys

WIDTH, HEIGHT, PICTURES = 64, 48, 40


def video1(r, wide):
    out = bytearray()
    left = WIDTH // 4 * (HEIGHT // 4)

    def colour():
        return struct.pack('<H', r.getrandbits(15)) if wide else bytes([r.randrange(256)])

    while left > 0:
        kind = r.randrange(4)
        if kind == 0:
            n = r.randint(1, min(left, 60))
            out += bytes([n & 255, 0x84 + (n >> 8)])
            left -= n
            continue
        if kind == 1:  # One colour.
            if wide:
                value = 0x8000 | r.getrandbits(15)
                if 0x8400 <= value < 0x8800:
                    value ^= 0x4000
                out += struct.pack('<H', value)
            else:
                out += bytes([r.randrange(256), r.choice([0x80, 0x81, 0x88, 0x8f])])
        elif kind == 2:  # Two.
            out += bytes([r.randrange(256), r.randrange(0x80)]) + colour() + colour()
        elif wide:  # Two for each quarter.
            out += bytes([r.randrange(256), r.randrange(0x80)]) + struct.pack('<H', 0x8000 | r.getrandbits(15)) + b''.join(colour() for _ in range(7))
        else:
            out += bytes([r.randrange(256), r.randrange(0x90, 0x100)]) + b''.join(colour() for _ in range(8))
        left -= 1
    return bytes(out)


def rle(r):
    out, x, y = bytearray(), 0, 0
    while y < HEIGHT:
        kind = r.randrange(5)
        room = WIDTH - x
        if kind == 0 or room == 0:
            out += b'\0\0'
            x, y = 0, y + 1
        elif kind == 1:
            dx, dy = r.randint(0, room - 1), r.randint(0, min(3, HEIGHT - 1 - y))
            out += bytes([0, 2, dx, dy])
            x, y = x + dx, y + dy
        elif kind == 2 and room >= 3:
            n = r.randint(3, room)
            out += bytes([0, n]) + r.randbytes(n) + b'\0' * (n % 2)
            x += n
        else:
            n = r.randint(1, room)
            out += bytes([n, r.randrange(256)])
            x += n
    return bytes(out + b'\0\1')


def bits(flags):
    out = bytearray()
    for i in range(0, len(flags), 32):
        word = flags[i:i + 32]
        word += [0] * (32 - len(word))
        out += struct.pack('>I', int(''.join(map(str, word)), 2))
    return bytes(out)


def cinepak(r, first, one_colour):
    strips, out = r.randint(1, 3), bytearray()
    for s in range(strips):
        inside = bytearray()
        for which in (0x2000, 0x2200):
            entry = (lambda: r.randbytes(4)) if one_colour else (lambda: r.randbytes(6))
            kind = which | (0x0400 if one_colour else 0)
            if not first and r.randrange(2):
                flags = [r.randrange(2) for _ in range(256)]
                body = b''.join(bits(flags[i:i + 32]) + b''.join(entry() for f in flags[i:i + 32] if f) for i in range(0, 256, 32))
                kind |= 0x0100
            else:
                body = b''.join(entry() for _ in range(256 if first else r.randint(1, 256)))
            inside += struct.pack('>HH', kind, len(body) + 4) + body
        squares = WIDTH // 4 * (HEIGHT // strips // 4)
        kind = 0x3000 if first else r.choice([0x3000, 0x3100, 0x3200])
        flags, groups, group = [], [], bytearray()

        def flag(value):
            nonlocal group
            if len(flags) % 32 == 0 and flags:
                groups.append(bytes(group))
                group = bytearray()
            flags.append(value)

        for _ in range(squares):
            if kind == 0x3200:
                group += r.randbytes(1)
                continue
            if kind == 0x3100:
                stays = r.randrange(2)
                flag(1 - stays)
                if stays:
                    continue
            fine = r.randrange(2)
            flag(fine)
            group += r.randbytes(4 if fine else 1)
        groups.append(bytes(group))
        if kind == 0x3200:
            body = groups[0]
        else:
            body = b''.join(bits(flags[32 * i:32 * i + 32]) + g for i, g in enumerate(groups))
        inside += struct.pack('>HH', kind, len(body) + 4) + body
        size = HEIGHT // strips
        out += struct.pack('>HHHHHH', 0x1000 if first else 0x1100, len(inside) + 12, 0, 0, size, WIDTH) + inside
    return struct.pack('>IHHH', (0 if r.randrange(2) else 1) << 24 | len(out) + 10, WIDTH, HEIGHT, strips) + bytes(out)


def chunk(name, body):
    return name + struct.pack('<I', len(body)) + body + b'\0' * (len(body) % 2)


def main():
    kind, seed, name = sys.argv[1], int(sys.argv[2]), sys.argv[3]
    r = random.Random(seed)
    depth, codec = {'video1': (16, b'CRAM'), 'video1_8': (8, b'CRAM'), 'rle': (8, b'\1\0\0\0'), 'cinepak': (24, b'cvid'), 'cinepak_8': (8, b'cvid')}[kind]
    pictures = []
    for i in range(PICTURES):
        if kind.startswith('video1'):
            pictures.append(video1(r, depth == 16))
        elif kind == 'rle':
            pictures.append(rle(r))
        else:
            pictures.append(cinepak(r, i == 0, depth == 8))
    palette = b''.join(r.randbytes(3) + b'\0' for _ in range(256)) if depth == 8 else b''
    form = struct.pack('<IiiHH4sIiiII', 40, WIDTH, HEIGHT, 1, depth, codec, 0, 0, 0, 256 if palette else 0, 0) + palette
    head = struct.pack('<4s4sIHHIIIIIIII4H', b'vids', codec, 0, 0, 0, 0, 1, 12, 0, PICTURES, 0, 0xffffffff, 0, 0, 0, WIDTH, HEIGHT)
    main_head = struct.pack('<14I', 83333, 0, 0, 0x10, PICTURES, 0, 1, 0, WIDTH, HEIGHT, 0, 0, 0, 0)
    offset, index, movie = 4, b'', b''
    for p in pictures:
        c = chunk(b'00dc', p)
        index += struct.pack('<4sIII', b'00dc', 0x10, offset, len(p))
        offset += len(c)
        movie += c
    lists = chunk(b'LIST', b'hdrl' + chunk(b'avih', main_head) + chunk(b'LIST', b'strl' + chunk(b'strh', head) + chunk(b'strf', form)))
    body = b'AVI ' + lists + chunk(b'LIST', b'movi' + movie) + chunk(b'idx1', index)
    with open(name, 'wb') as f:
        f.write(chunk(b'RIFF', body))


main()
