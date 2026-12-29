#!/bin/bash
# Paints the clouds of the animated skies and writes src/skypics.ts. The menu draws the stars on its own.
set -e; cd "$(dirname "$0")/.."; T=$(mktemp -d); gcc -O3 -march=native -ffast-math -fopenmp tools/skies.c -o "$T/skies" -lm
i=0; for s in nebula:6 aurora:6 sunset:6 meteors:2; do n=${s%:*}; "$T/skies" $i 1536 ${s#*:} | ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s 1536x768 -i - -q:v 3 -pix_fmt yuvj420p "$T/$n-%d.jpg" & i=$((i+1)); done; wait
{ echo "// Made by tools/skies.sh"; echo "export const SKYPICS: Record<string, string[]> = {"
for n in nebula aurora sunset meteors; do echo "  $n: ["; for f in "$T/$n"-*.jpg; do echo "    \"$(base64 -w0 "$f")\","; done; echo "  ],"; done; echo "};"; } > src/skypics.ts
rm -r "${T:?}"; ls -la src/skypics.ts
