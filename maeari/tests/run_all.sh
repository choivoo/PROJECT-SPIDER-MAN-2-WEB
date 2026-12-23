#!/bin/bash
# Runs every automated check side by side. Each scene gets its own HOME so saves never collide.
cd "$(dirname "$0")/.."; godot --headless --import >/dev/null 2>&1; d=$(mktemp -d)
job() { n=$1; shift; mkdir -p "$d/$n"; (HOME="$d/$n" "$@" >"$d/$n.log" 2>&1; echo $? >"$d/$n.code") & }
job validate python3 tools/validators/validate.py
job rules tests/run_scene.sh test_rules
for i in 0 1 2; do T=60 job play$i tests/run_scene.sh test_play $i; done
for q in a b; do T=60 job input_$q tests/run_scene.sh test_input $q; done
wait; bad=0; for c in "$d"/*.code; do n=$(basename "$c" .code); [ "$(cat "$c")" = 0 ] && echo "PASS $n" || { echo "FAIL $n"; tail -8 "$d/$n.log"; bad=1; }; done; grep -h 'INFO partner' "$d"/*.log; rm -rf "$d"; exit $bad
