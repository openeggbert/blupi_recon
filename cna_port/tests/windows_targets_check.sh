#!/bin/sh
# Every targets.json target with the Windows (MinGW) programs under Wine, headless (docs/STATUS.md, Windows):
# the program recognises the target's data (edition, installed language) and plays its title screen and
# attract demo, as tests/cna_target.cmake checks on Linux. Usage: windows_targets_check.sh BUILD DATA_ROOT OUT
set -u
BUILD=$1; DATA=$2; OUT=$3
export WINEDEBUG=-all WINEPREFIX=$HOME/.wine-cna-d3d11
unset SDL_VIDEO_DRIVER SDL_VIDEODRIVER
mkdir -p "$OUT"
cd "$OUT" || exit 1   # caches Wine's graphics layers write go into the results folder
fails=0
for t in "sb1/blupi/us:blupi-cna:sb1-blupi-us:us" "sb1/blupi/de:blupi-cna:sb1-blupi-de:de" "sb1/blupi/fr:blupi-cna:sb1-blupi-fr:fr" \
         "sb1/blupi/demo:blupi-demo-cna:sb1-blupi-demo:us" "sb1/eggbert/en:blupi-cna:sb1-eggbert-en:en" \
         "sb1/eggbert/de:blupi-cna:sb1-eggbert-de:de" "sb1/eggbert/es:blupi-cna:sb1-eggbert-es:es" \
         "sb1/eggbert/fr:blupi-cna:sb1-eggbert-fr:fr" "sb1/eggbert/it:blupi-cna:sb1-eggbert-it:it" \
         "sb1/eggbert/pt:blupi-cna:sb1-eggbert-pt:pt" "sb1/eggbert/demo:eggbert-demo-cna:sb1-eggbert-demo:en" \
         "sb1/eggbert/value:eggbert-value-cna:sb1-eggbert-value:en" "sb2/blupi/en:blupi2-cna:sb2-blupi-en:en" \
         "sb2/blupi/de:blupi2-cna:sb2-blupi-de:de" "sb2/blupi/fr:blupi2-cna:sb2-blupi-fr:fr" \
         "sb2/eggbert/en:blupi2-cna:sb2-eggbert-en:en"; do
    target=${t%%:*}; rest=${t#*:}; exe=${rest%%:*}; rest=${rest#*:}; folder=${rest%%:*}; code=${rest#*:}
    id=$(echo "$target" | tr / _)
    rm -rf "$OUT/$id"; mkdir -p "$OUT/$id/user"
    wdata=$(winepath -w "$DATA/$folder"); wuser=$(winepath -w "$OUT/$id/user"); wtrace=$(winepath -w "$OUT/$id/trace.txt")
    timeout 300 wine "$BUILD/$exe.exe" --headless --verbose --data "$wdata" --user "$wuser" --frames 1500 --trace "$wtrace" \
        > "$OUT/$id/output.txt" 2>&1
    rc=$?
    lang=$(tr -d '\r' < "$OUT/$id/output.txt" | grep -o "language: [^\[]*(${code}, [^)]*)" | head -1)
    title=$(grep -c " 1524 " "$OUT/$id/trace.txt" 2>/dev/null); play=$(grep -c " 1525 " "$OUT/$id/trace.txt" 2>/dev/null)
    ok=PASS
    if [ "$rc" != 0 ] || [ -z "$lang" ] || [ "${title:-0}" = 0 ] || [ "${play:-0}" = 0 ]; then ok=FAIL; fails=$((fails+1)); fi
    echo "$ok $target ($exe): exit $rc; $lang; title checkpoints $title, attract checkpoints $play"
done
wineserver -k 2> /dev/null
exit $fails
