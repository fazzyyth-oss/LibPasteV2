# Runs the root part of the app under Android's shell with a fake game and a fake injector.
set -e
mkdir -p /data/local/tmp
T=$(mktemp -d); P="$T/pack"; D=/data/media/0/Download; W=/data/local/tmp/libpaste; mkdir -p "$T/bin" "$P/files" "$D"
[ ! -e "$D/libpaste" ] || { echo "$D/libpaste is in the way"; exit 1; }
cp apk/go.sh apk/log.sh "$P"; cp run-android.sh "$P/files"; echo js1 >"$P/files/libpaste.js"
printf 'echo package:com.AnotherAxiom.GorillaTag\n' >"$T/bin/pm"; printf 'echo "    versionName=1.1.155"\n' >"$T/bin/dumpsys"
printf 'touch "%s/up"\n' "$T" >"$T/bin/monkey"; printf '[ -f "%s/up" ] && echo %s || exit 1\n' "$T" $$ >"$T/bin/pidof"
cat >"$T/inj" <<'X'
#!/bin/sh
trap 'exit 0' TERM
echo "mute: test"; echo "ready so hold Y"
while :; do sleep 0.2; done
X
chmod +x "$T"/bin/* "$T/inj"; export PATH="$T/bin:$PATH"; go() { setsid mksh "$P/go.sh" "$P" "$T/inj" "$1" </dev/null >/dev/null 2>&1; }
mksh "$P/log.sh" | grep -q "no log yet"
go run & A=$!; sleep 1; grep -q "Starting Gorilla Tag" "$P/status.txt"; go run; grep -q "Starting Gorilla Tag" "$P/status.txt"; wait $A
cat "$P/status.txt"; [ "$(tail -n 1 "$P/status.txt")" = "@done 0" ]; grep -q "is running" "$P/status.txt"; [ "$(grep -c Injecting "$P/status.txt")" = 1 ]
I=$(cat $W/pid); kill -0 "$I"; [ "$(cat $W/libpaste.js)" = js1 ]; mksh "$P/log.sh" | grep -q "mute: test"
# An update swaps the files and leaves your capes alone.
echo mine >"$D/libpaste/libpaste/capes/a.png"; echo js2 >"$P/files/libpaste.js"; go run; [ "$(cat $W/libpaste.js)" = js2 ]; [ "$(cat "$D/libpaste/libpaste/capes/a.png")" = mine ]; ! kill -0 "$I" 2>/dev/null; I=$(cat $W/pid); kill -0 "$I"
go stop; grep -q "Stopped" "$P/status.txt"; ! kill -0 "$I" 2>/dev/null; [ ! -e /data/local/tmp/libpaste-app.pid ]
# A folder that was unzipped one level higher keeps getting used.
mv "$D/libpaste/libpaste" "$T/x"; rmdir "$D/libpaste"; mv "$T/x" "$D/libpaste"; go stop; [ ! -d "$D/libpaste/libpaste" ]; grep -q "@done 0" "$P/status.txt"
rm "$D/libpaste/libpaste.js" "$P/files/libpaste.js"; if go run; then exit 9; fi; grep -q "libpaste.js is missing" "$P/status.txt"; grep -q "@done 1" "$P/status.txt"
rm -r /data/media/0/Download/libpaste; echo "app script ok"
