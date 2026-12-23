#!/bin/bash
# Headless test scene. Any engine script error counts as failure, and a script that cannot compile fails at once.
cd "$(dirname "$0")/.."; log=$(mktemp); timeout ${T:-100} godot --headless --path . "res://tests/$1.tscn" -- "${@:2}" >"$log" 2>&1 & pid=$!
while kill -0 $pid 2>/dev/null; do if grep -qE 'Parse Error|Compile Error' "$log"; then sleep 0.5; kill $pid; break; fi; sleep 0.3; done; wait $pid; code=$?
grep -E '^(OK|FAIL|INFO)|SCRIPT ERROR|Parse Error|at: .*res:' "$log" | sort | uniq -c | sort -rn | head -${N:-20}
if [ $code -ne 0 ] || grep -q 'SCRIPT ERROR' "$log" || ! grep -q '^OK' "$log"; then echo "=> $1 $2 FAILED (exit $code)"; rm "$log"; exit 1; fi; echo "=> $1 $2 passed"; rm "$log"
