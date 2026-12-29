#!/bin/bash
# Makes the launcher app: tools/apk.sh <android.jar>   Needs aapt dalvik-exchange zipalign apksigner and a JDK.
# DEV=7 makes it dev build 7. The key in apk/key.jks is private and every update needs the same one.
set -e
cd "$(dirname "$0")/.."
JAR=${1:?}; T=$(mktemp -d); V=$(node -p 'require("./package.json").version'); DEV=${DEV:-0}
# The last four digits are the dev build so every one of them is newer than the one before.
CODE=$(DEV=$DEV node -p 'const [a,b,c]=require("./package.json").version.split(".");(a*10000+b*100+ +c)*10000+ +process.env.DEV')
[ "$DEV" = 0 ] || V="${V} Dev Build $DEV"
[ -f apk/key.jks ] || { echo "apk/key.jks is missing. An app with another key cannot update the old one."; exit 1; }
mkdir -p "$T/classes" "$T/apk/lib/arm64-v8a" "$T/assets/files" dist out
javac -nowarn --release 8 -cp "$JAR" -d "$T/classes" apk/src/gg/libpaste/launcher/*.java 2>&1 | grep -v "JAVA_TOOL\|warning\|^$" || true
dalvik-exchange --dex --min-sdk-version=26 --output="$T/apk/classes.dex" "$T/classes" 2>&1 | grep -v JAVA_TOOL || true
cp apk/go.sh apk/log.sh apk/update.sh "$T/assets/"
bash tools/cover.sh "$JAR"; bash tools/inject.sh
cp dist/libpaste.js dist/cover.dex run-android.sh LICENSE-*.txt "$T/assets/files/"; cp node_modules/frida-il2cpp-bridge/LICENSE "$T/assets/files/LICENSE-frida-il2cpp-bridge.txt"; cp README.md "$T/assets/files/README.txt"
cp vendor/frida-inject "$T/apk/lib/arm64-v8a/libfrida-inject.so"
aapt package -f -M apk/AndroidManifest.xml -S apk/res -A "$T/assets" -I "$JAR" --version-code "$CODE" --version-name "$V" -F "$T/raw.apk"
R="$T/raw.apk"; (cd "$T/apk" && zip -qr9 "$R" classes.dex lib)
zipalign -f 4 "$T/raw.apk" "$T/aligned.apk"
apksigner sign --ks apk/key.jks --ks-pass pass:libpaste --out out/LibPaste.apk "$T/aligned.apk" 2>/dev/null
apksigner verify --min-sdk-version 29 out/LibPaste.apk 2>&1 | grep -v JAVA_TOOL || true
ls -la out/LibPaste.apk
