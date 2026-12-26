#!/bin/sh
# Two games on two computers with a cable between them. The computers are two
# network namespaces, which need no rights but those of the user; the cable can
# be made slow and unreliable.
#   tests/two_computers.sh <meet_program> <installed game> <first|second> [<delay in ms> <loss in %>]
# $BLUPI_RUN: what runs the programs, if this system cannot (wine).
PATH=$PATH:/usr/sbin:/sbin
[ "$INSIDE" ] || exec env INSIDE=1 unshare -Urn sh "$0" "$@"
PROGRAM=$1 DATA=$2 GAME=$3 DELAY=$4 LOSS=$5
unshare -n sleep 300 & OTHER=$!
OUT=$(mktemp -d); trap 'kill $OTHER 2>/dev/null; rm -rf "$OUT"' EXIT
sleep 0.3
mkdir "$OUT/1" "$OUT/2"
set -e
ip link add cable1 type veth peer name cable2 netns $OTHER
computer() {    # <number>: its network, as a home router would set it
	ip link set lo up; ip addr add 192.168.77.$1/24 dev cable$1; ip link set cable$1 up; ip route add default dev cable$1
	if [ "$DELAY" ]; then tc qdisc add dev cable$1 root netem delay ${DELAY}ms loss ${LOSS}%; fi
}
computer 1
nsenter -t $OTHER -n sh -c "DELAY=$DELAY LOSS=$LOSS; $(sed -n '/^computer()/,/^}/p' "$0"); computer 2"
set +e
sleep 1
export WINEDEBUG=-all
# Every computer has a Wine of its own: the network of its programs is that of
# its server. They stay beside the program for the next time, because making one
# writes 1.4 GB to the disk.
WINES=$(dirname "$PROGRAM")/wines
if [ "$BLUPI_RUN" ]; then
	export WINEDLLOVERRIDES="mscoree,mshtml="
	mkdir -p "$WINES"
	for n in 1 2; do
		WINEPREFIX="$WINES/$n" wineserver -k
		[ -f "$WINES/$n/system.reg" ] || WINEPREFIX="$WINES/$n" $BLUPI_RUN wineboot -i
		WINEPREFIX="$WINES/$n" wineserver -w
	done > /dev/null 2>&1
fi
WINEPREFIX="$WINES/2" nsenter -t $OTHER -n $BLUPI_RUN "$PROGRAM" "$DATA" $GAME join 28640 "$OUT/2" leaves > "$OUT/2/log" 2>&1 &
JOINING=$!
echo "The one who holds the session:"; WINEPREFIX="$WINES/1" $BLUPI_RUN "$PROGRAM" "$DATA" $GAME host 28640 "$OUT/1"; RESULT=$?
wait $JOINING || RESULT=1
echo "The one who joins:"; cat "$OUT/2/log"
if [ "$BLUPI_RUN" ]; then
	WINEPREFIX="$WINES/1" wineserver -w
	WINEPREFIX="$WINES/2" wineserver -w
fi
exit $RESULT
