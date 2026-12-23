#!/bin/bash
# tests/shot.sh <scene> <args...> : run a scene on a virtual display, print only real errors
cd "$(dirname "$0")/.."; s=$1; shift
timeout 170 xvfb-run -a -s "-screen 0 1600x900x24" godot --path . --audio-driver Dummy --resolution ${RES:-1600x900} "$s" -- "$@" 2>&1 | grep -E 'SCRIPT ERROR|SHADER ERROR|Parse Error|^ERROR|^OK|^INFO|^FAIL|at: ' | grep -v shader_cache | head -${LINES_MAX:-20}
