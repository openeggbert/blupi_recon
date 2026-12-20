#!/bin/sh
# Runs cna_repro_software_window with RENDERER on the X display and reports the mean colour of its window
# after 1.5 s (red: 1 0 0). Usage: repro_software_window.sh EXE RENDERER WORK
set -eu
EXE=$1; RENDERER=$2; WORK=$3
rm -rf "$WORK"; mkdir -p "$WORK"
"$EXE" "$RENDERER" > "$WORK/output.txt" 2>&1 &
pid=$!
sleep 1.5
win=$(xdotool search --pid "$pid" 2>/dev/null | head -1 || true)
if [ -n "$win" ]; then
    xwd -silent -id "$win" > "$WORK/window.xwd"
    convert "$WORK/window.xwd" -format "$RENDERER: window %wx%h, mean colour %[fx:mean.r] %[fx:mean.g] %[fx:mean.b]\n" info:
else
    echo "$RENDERER: no window"
fi
wait "$pid"
