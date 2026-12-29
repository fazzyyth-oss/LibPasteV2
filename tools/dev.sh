#!/bin/bash
# Makes one dev build: tools/dev.sh <number> <android.jar>
set -e
cd "$(dirname "$0")/.."
export DEV=${1:?}
printf '%s' "$DEV" | grep -Eqx '[0-9]{1,4}' || { echo "The number has to be 0 to 9999"; exit 1; }
cp src/build.ts /tmp/libpaste-build.ts; trap 'cp /tmp/libpaste-build.ts src/build.ts' EXIT
sed -i "s/DEV: number = [0-9]*/DEV: number = $DEV/" src/build.ts
npm run -s build
bash tools/apk.sh "${2:?}"
