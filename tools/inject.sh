#!/bin/bash
# Gets the Frida injector for the headset. It is too big for the repo.
set -e
cd "$(dirname "$0")/.."
SUM=ae6462ebf150ead2aa3be338acfd5e264cd250d5cd4418828b7a3519f342fda4; F=vendor/frida-inject; mkdir -p vendor
good() { echo "$SUM  $1" | sha256sum -c --status 2>/dev/null; }
good $F && exit 0
curl -fsSL --retry 3 https://github.com/frida/frida/releases/download/17.32.3/frida-inject-17.32.3-android-arm64.xz | xz -d >$F.new
good $F.new || { echo "The injector is not the one we know."; exit 1; }
mv $F.new $F
