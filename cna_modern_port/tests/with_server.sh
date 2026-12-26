#!/bin/sh
# Runs a test with a Free Direct server of its own on this computer.
#   tests/with_server.sh <free-direct-server> [server options] -- <test program> [arguments]
# $BLUPI_RUN: what runs the program, if this system cannot (wine).
# The program gets the address of the server as its last argument.
SERVER=$1; shift
OPTIONS=
while [ "$1" != -- ]; do OPTIONS="$OPTIONS $1"; shift; done
shift
PORT=$((29200 + $$ % 300 * 2))
LOG=$(mktemp)
"$SERVER" --host 127.0.0.1 --port $PORT $OPTIONS > "$LOG" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; wait $PID 2>/dev/null; rm -f "$LOG"' EXIT
sleep 1
$BLUPI_RUN "$@" "ws://127.0.0.1:$PORT"
RESULT=$?
[ $RESULT = 0 ] || tail -20 "$LOG"
exit $RESULT
