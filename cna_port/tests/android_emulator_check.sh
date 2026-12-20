#!/bin/sh
# The CNA port's APK on an Android emulator (cna_port/android/README.md; docs/STATUS.md, Android): starts the
# AVD without a window, installs the APK, copies each game's data into the app's private files folder (where
# SetupActivity imports it; adb push and run-as, a debug APK), starts each game for a bounded number of frames, and keeps a screenshot
# and the game's log lines. The emulator is stopped at the end, whatever happened.
#
# Usage: android_emulator_check.sh APK DATA_ROOT OUT [AVD]
#   DATA_ROOT: build/cna-data (its archive/ folders are pushed). OUT: results folder. AVD default galaxy-test.
set -u
APK=$1; DATA=$2; OUT=$3; AVD=${4:-galaxy-test}
SDK=${ANDROID_HOME:-$HOME/Android/Sdk}
PORT=5582   # a console port of its own: the adb commands below never reach another emulator or a device
ADB="$SDK/platform-tools/adb -s emulator-$PORT"
PKG=com.openeggbert.speedyblupi.cna
EXT=/sdcard/Android/data/$PKG/files
mkdir -p "$OUT"
"$SDK/emulator/emulator" -avd "$AVD" -port "$PORT" -read-only -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect \
    > "$OUT/emulator.log" 2>&1 &
EMU=$!
stop() { $ADB emu kill > /dev/null 2>&1; sleep 3; kill "$EMU" 2> /dev/null; wait "$EMU" 2> /dev/null; }
trap stop EXIT INT TERM
$ADB wait-for-device
i=0
while [ "$($ADB shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != "1" ] && [ $i -lt 120 ]; do sleep 2; i=$((i+1)); done
$ADB shell getprop ro.product.cpu.abi > "$OUT/abi.txt"
$ADB install -r "$APK" > "$OUT/install.txt" 2>&1 || { echo "install failed"; cat "$OUT/install.txt"; exit 1; }
$ADB shell mkdir -p "$EXT"
# game : folder in files : archive folder
for g in "sb1:game:SpeedyBlupi_v1.0" "sb2:game2:SpeedyEggbert2_v1.0" "eggbert-demo:game-eggbert-demo:SpeedyEggbertDemo_v1.0" \
         "eggbert-value:game-eggbert-value:SpeedyEggbertSEValueware_v1.0" "blupi-demo:game-blupi-demo:SpeedyBlupiDemo_v0.8" \
         "sb1-again:game:SpeedyBlupi_v1.0"; do
    # sb1-again: Speedy Blupi 1 once more, after the first start of the emulator's session.
    game=${g%%:*}; rest=${g#*:}; folder=${rest%%:*}; src=${rest#*:}
    extra=${game%-again}
    # Into the app's private files folder, as SetupActivity's import puts it (run-as: a debug APK).
    $ADB shell rm -rf "/data/local/tmp/blupi/$folder"
    $ADB shell mkdir -p /data/local/tmp/blupi
    $ADB push "$DATA/archive/$src" "/data/local/tmp/blupi/$folder" > "$OUT/$game-push.txt" 2>&1
    $ADB shell run-as $PKG sh -c "'mkdir -p files; rm -rf files/$folder; cp -r /data/local/tmp/blupi/$folder files/$folder'" >> "$OUT/$game-push.txt" 2>&1
    $ADB logcat -c
    $ADB shell am start -W -n "$PKG/.SetupActivity" --es game "$extra" --es args "'--frames 400'" > "$OUT/$game-start.txt" 2>&1
    sleep 12
    $ADB exec-out screencap -p > "$OUT/$game.png"
    sleep 12
    $ADB logcat -d 2>&1 | grep -E "blupi-cna|SDL|AndroidRuntime|DEBUG" > "$OUT/$game-log.txt"
    $ADB shell am force-stop "$PKG"
    echo "$game: $(grep -o 'CNA renderer [A-Z0-9]*' "$OUT/$game-log.txt" | head -1); $(grep -o 'language: [^(]*([a-z]*' "$OUT/$game-log.txt" | head -1); $(grep -o 'presented [0-9]* frames in [0-9.]* s' "$OUT/$game-log.txt" | head -1)"
done
