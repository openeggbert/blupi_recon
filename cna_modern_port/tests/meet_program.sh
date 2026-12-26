#!/bin/sh
# Lets the new game and the real program of the SDL3 port play
# together, without a screen: the port gets its clicks from a script.
#   tests/meet_program.sh <build folder of this port> [second|first] ["<place of the connection>"]
# Once the port holds the session, once the new game.
REPO=$(cd "$(dirname "$0")/../.." && pwd); BUILD=$1; GAME=${2:-second}
if [ "$GAME" = first ]; then PROGRAM=blupi-sdl3; DATA=$REPO/build/cna-data/sb1-blupi-us; else PROGRAM=blupi2-sdl3; DATA=$REPO/build/cna-data/sb2-eggbert-en; fi
PORT_PROGRAM=$REPO/build/port-linux/$PROGRAM
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
[ -n "$KEEP" ] && OUT=$KEEP && mkdir -p "$OUT" && trap - EXIT
RESULT=0
# From the start to the list of sessions; `$1` frames later the rest.
start() {
	cat <<S
10 key 13
14 key 13
18 key 13
30 click $1
36 click 242 409
S
}
CONNECTIONS=$3
play() {
	WHO=$1; NUMBER=$2
	mkdir -p "$OUT/$WHO"
	timeout 90 env SDL_VIDEO_DRIVER=dummy SDL_AUDIO_DRIVER=dummy SDL_VIDEODRIVER=dummy SDL_AUDIODRIVER=dummy "$PORT_PROGRAM" --data "$DATA" --user "$OUT/$WHO/user" --windowed --scale 1 \
		--net-port "$NUMBER" --input "$OUT/$WHO/script" --frames "$FRAMES" --screenshot "$SHOT:$OUT/$WHO/port.bmp" > "$OUT/$WHO/port.log" 2>&1 &
	PID=$!
	"$BUILD/tests/meet_program" "$DATA" "$GAME" "$3" "$NUMBER" "$OUT/$WHO" || RESULT=1
	kill $PID 2>/dev/null; wait $PID 2>/dev/null
}
NUMBER=$((28900 + $$ % 40 * 2))
mkdir -p "$OUT/port_holds" "$OUT/modern_holds"

echo "The port holds the session:"
{ start "$CONNECTIONS"; cat <<S
70 click 182 409
80 char 80
82 char 111
84 char 114
86 char 116
95 click 242 346
300 click 308 118
360 click 528 409
400 keydown 39
430 keyup 39
520 key 27
530 click 433 282
S
} > "$OUT/port_holds/script"
FRAMES=640 SHOT=440 play port_holds $NUMBER join

echo "The new game holds the session:"
{ start "$CONNECTIONS"; cat <<S
60 click 140 409
200 click 308 160
400 keydown 39
430 keyup 39
520 key 27
530 click 433 282
S
} > "$OUT/modern_holds/script"
FRAMES=640 SHOT=440 play modern_holds $((NUMBER + 200)) host
exit $RESULT
