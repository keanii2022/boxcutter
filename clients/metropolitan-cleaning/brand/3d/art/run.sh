#!/bin/zsh
# Waits until no other Blender is running (this Mac shares one), then runs one headless job.
# usage: ./run.sh [blend file or -] script.py [args...]
cd "${0:A:h}"
blend=$1; shift
script=$1; shift
while pgrep -i -q blender; do sleep 5; done
if [[ $blend == - ]]; then
  /opt/homebrew/bin/blender -b -P "$script" -- "$@" 2>&1 | grep -E "Error|Traceback|WROTE|Saved|line [0-9]" | head -20
else
  /opt/homebrew/bin/blender -b "$blend" -P "$script" -- "$@" 2>&1 | grep -E "Error|Traceback|WROTE|Saved|line [0-9]" | head -20
fi
