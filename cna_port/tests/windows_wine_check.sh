#!/bin/sh
# The Windows (MinGW) build of the CNA port under Wine (docs/STATUS.md, Windows): blupi-cna.exe with every
# renderer compiled in, 100 game frames in a 640x480 window, every presented frame read back and compared
# (--cna-present-check). Run it on a private display (CNA's tools/platform/run_gpu_tests_private.sh --exec).
# Wine prefixes and wrappers are CNA's own: DIRECTX9 through DXVK (scripts/run-wine-dxvk9.sh, which fails a
# run that fell back to WineD3D); the others in the same DXVK prefix (OpenGL through Wine's opengl32 on the
# host's Mesa; SDLGPU on the backend SDL finds there). In CNA's Direct3D 12 prefix (vkd3d-proton,
# scripts/run-wine-vkd3d.sh) SDLGPU crashed inside Wine's own wined3d.dll (docs/STATUS.md, Windows).
# OPENGLES3 needs ANGLE's libEGL.dll and libGLESv2.dll next to the program (Windows has no GLES driver).
# Usage: windows_wine_check.sh BUILD DATA OUT [RENDERER...]
set -u
BUILD=$1; DATA=$2; OUT=$3; shift 3
CNA=${BLUPI_CNA_ROOT:-$(cd "$(dirname "$0")/../../../../libcna/cna" && pwd)}
RENDERERS=${*:-"SDLGPU DIRECTX9 OPENGL33 OPENGLES3 FNA3D SOFTWARE HEADLESS STUB"}
mkdir -p "$OUT"
cd "$OUT" || exit 1   # DXVK and vkd3d-proton write their shader caches into the working folder
export WINEDEBUG=-all SDL_AUDIO_DRIVER=dummy DXVK_STATE_CACHE_PATH="$OUT"
# The private display sets SDL_VIDEO_DRIVER=x11 for Linux programs; the Windows SDL under Wine has its own.
unset SDL_VIDEO_DRIVER SDL_VIDEODRIVER
EXE="$BUILD/blupi-cna.exe"
WDATA=$(WINEPREFIX=$HOME/.wine-cna-d3d11 winepath -w "$DATA" 2>/dev/null)
for r in $RENDERERS; do
    rm -rf "$OUT/user-$r"; mkdir -p "$OUT/user-$r"
    WUSER=$(WINEPREFIX=$HOME/.wine-cna-d3d11 winepath -w "$OUT/user-$r" 2>/dev/null)
    set -- --renderer "$r" --cna-present-check --windowed --scale 1 --color 16 --frames 100 --data "$WDATA" --user "$WUSER"
    case $r in
        DIRECTX9) timeout 180 "$CNA/scripts/run-wine-dxvk9.sh" "$EXE" "$@" > "$OUT/$r.txt" 2>&1 ;;
        *) WINEPREFIX=$HOME/.wine-cna-d3d11 timeout 180 wine "$EXE" "$@" > "$OUT/$r.txt" 2>&1 ;;
    esac
    rc=$?
    echo "$r: exit $rc; $(grep -o 'cna-present-check: [^\r]*' "$OUT/$r.txt" | head -1); $(grep -o 'presented [0-9]* frames in [0-9.]* s' "$OUT/$r.txt" | head -1)"
done
WINEPREFIX=$HOME/.wine-cna-d3d11 wineserver -k 2> /dev/null
WINEPREFIX=$HOME/.wine-cna-d3d12 wineserver -k 2> /dev/null
exit 0
