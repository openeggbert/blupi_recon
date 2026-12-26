#!/bin/sh
# Films as this program sees them against ffmpeg:
#   tests/films.sh <the test program films> [film.avi ...]
# $BLUPI_RUN: what runs the program, if this system cannot (wine).
# Without films it makes some itself, in every codec that ffmpeg can write.
FILMS=$1; shift
command -v ffmpeg > /dev/null || { echo "no ffmpeg"; exit 77; }
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
RESULT=0

# compare <film> [allowed difference]
compare() {
	ffmpeg -v error -y -i "$1" -an -fps_mode passthrough -f rawvideo -pix_fmt rgb24 "$WORK/pictures" || RESULT=1
	$BLUPI_RUN "$FILMS" "$1" "$WORK/pictures" "${2:-0}" || RESULT=1
}
# make <name> <options of ffmpeg ...>
make() {
	name=$1; shift
	ffmpeg -v error -y -f lavfi -i testsrc=size=160x120:rate=12:duration=3 -f lavfi -i sine=frequency=440:sample_rate=22050:duration=3 "$@" "$WORK/$name.avi" && compare "$WORK/$name.avi"
}

if [ $# -gt 0 ]; then
	for film; do compare "$film"; done
	exit $RESULT
fi
make video1 -c:v msvideo1 -c:a pcm_u8
make cinepak -c:v cinepak -c:a pcm_s16le
make rle -c:v msrle -pix_fmt pal8 -c:a pcm_u8
make plain -c:v rawvideo -pix_fmt bgr24 -c:a pcm_s16le
make plain_five_bits -c:v rawvideo -pix_fmt rgb555le -an
# And what no encoder writes: random commands in every form there is.
if command -v python3 > /dev/null; then
	for kind in video1 video1_8 rle cinepak cinepak_8; do
		for seed in 1 2 3 4 5 6; do
			python3 "$(dirname "$0")/random_film.py" $kind $seed "$WORK/random_$kind$seed.avi" && compare "$WORK/random_$kind$seed.avi" || RESULT=1
		done
	done
fi
exit $RESULT
