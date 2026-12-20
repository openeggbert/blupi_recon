#!/bin/sh
# What a CNA renderer shows on the screen (tests/CMakeLists.txt, cna_window_visible_*): the program runs in
# a 640x480 window on the (private) X display; after 3 s, on the static title screen, the window's
# client area is captured from the X server (xwd), and compared with the frame the program itself
# wrote (--screenshot): the renderer must have put the game's frame on the screen.
# Usage: window_visible.sh EXE DATA RENDERER WORK   (needs DISPLAY, xwd and ImageMagick's convert)
set -eu
EXE=$1; DATA=$2; RENDERER=$3; WORK=$4
rm -rf "$WORK"; mkdir -p "$WORK/user"
"$EXE" --renderer "$RENDERER" --windowed --scale 1 --data "$DATA" --user "$WORK/user" --color 16 \
       --frames 100 --screenshot 60:"$WORK/frame.bmp" > "$WORK/output.txt" 2>&1 &
pid=$!
sleep 3
win=$(xdotool search --pid "$pid" 2>/dev/null | head -1 || true)
[ -n "$win" ] || win=$(xdotool search --name "Speedy" 2>/dev/null | head -1 || true)
if [ -z "$win" ]; then echo "no window of the program on $DISPLAY"; wait "$pid" || true; exit 1; fi
xwd -silent -id "$win" > "$WORK/window.xwd"
wait "$pid"
convert "$WORK/window.xwd" "$WORK/window.png"
convert "$WORK/frame.bmp" "$WORK/frame.png"
# The share of the window's pixels equal to the program's own frame (both 640x480).
size=$(convert "$WORK/window.png" -format "%wx%h" info:)
diff=$(compare -metric AE "$WORK/window.png" "$WORK/frame.png" null: 2>&1 || true)
echo "$RENDERER: window $size, $diff of 307200 pixels differ from the program's frame"
[ "$size" = "640x480" ] || exit 1
[ "${diff%%.*}" -lt 15360 ] || exit 1   # under 5 %: the game's own cursor may have moved
