#!/bin/bash
# Builds the tiny program that gets the picture of a song: tools/cover.sh <android.jar>   Needs dalvik-exchange and a JDK.
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
javac -nowarn --release 8 -cp "${1:?}" -d "$T" cover/src/gg/libpaste/cover/*.java 2>&1 | grep -v "JAVA_\|warning\|Note:\|^$" || true
dalvik-exchange --dex --min-sdk-version=26 --output=dist/cover.dex "$T" 2>&1 | grep -v JAVA_ || true
ls -la dist/cover.dex
