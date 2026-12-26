#!/usr/bin/env python3
"""A game pad that is not there, for trying the program (Linux, /dev/uinput):
   tests/virtual_pad.py <command> ...
wait <s>, stick <x> <y> (-1 to 1), cross <x> <y>, down <button>, up <button>;
the buttons are a b x y left right back start. It goes when the script ends."""
import fcntl
import os
import struct
import sys
import time

SET_EVENTS, SET_KEYS, SET_AXES, CREATE, DESTROY = 0x40045564, 0x40045565, 0x40045567, 0x5501, 0x5502
KEY, AXIS = 1, 3
BUTTONS = {'a': 304, 'b': 305, 'x': 307, 'y': 308, 'left': 310, 'right': 311, 'back': 314, 'start': 315}
STICK, CROSS = (0, 1), (16, 17)


def main():
    pad = os.open('/dev/uinput', os.O_WRONLY | os.O_NONBLOCK)
    for kind in (KEY, AXIS):
        fcntl.ioctl(pad, SET_EVENTS, kind)
    for button in [*BUTTONS.values(), 316, 317, 318]:
        fcntl.ioctl(pad, SET_KEYS, button)
    least, most = [0] * 64, [0] * 64
    for axis in (0, 1, 3, 4):
        least[axis], most[axis] = -32768, 32767
    for axis in (2, 5):
        most[axis] = 255
    for axis in CROSS:
        least[axis], most[axis] = -1, 1
    for axis in (0, 1, 2, 3, 4, 5, *CROSS):
        fcntl.ioctl(pad, SET_AXES, axis)
    # It says it is the most common pad there is, so that every program knows it.
    os.write(pad, struct.pack('80sHHHHI', b'Microsoft X-Box 360 pad', 3, 0x045e, 0x028e, 0x0114, 0) + struct.pack('256i', *most, *least, *[0] * 128))
    fcntl.ioctl(pad, CREATE)

    def tell(*events):
        for kind, code, value in (*events, (0, 0, 0)):
            os.write(pad, struct.pack('llHHi', 0, 0, kind, code, value))

    words = iter(sys.argv[1:])
    for word in words:
        if word == 'wait':
            time.sleep(float(next(words)))
        elif word in ('down', 'up'):
            tell((KEY, BUTTONS[next(words)], int(word == 'down')))
        elif word == 'stick':
            tell(*((AXIS, axis, round(float(next(words)) * 32767)) for axis in STICK))
        elif word == 'cross':
            tell(*((AXIS, axis, int(next(words))) for axis in CROSS))
        else:
            sys.exit(f'no such command: {word}')
    fcntl.ioctl(pad, DESTROY)


main()
