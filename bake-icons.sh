#!/usr/bin/env bash
set -euo pipefail

for res in 16 32 48 128; do
	inkscape source-icon.svg -o "resources/icon$res.png" -w $res -h $res
done
