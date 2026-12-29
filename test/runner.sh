# Runs run-android.sh under Android's shell with a fake game and a fake injector.
set -e
mkdir -p /data/local/tmp
T=$(mktemp -d); mkdir -p "$T/bin" "$T/dl/lib paste"; D="$T/dl/lib paste"; cp run-android.sh "$D"; echo x >"$D/libpaste.js"; echo dex >"$D/cover.dex"; W=/data/local/tmp/libpaste
cat >"$T/bin/pm" <<X
echo package:com.foo; echo package:com.SPM.GorillaTag; echo package:com.AnotherAxiom.GorillaTag
X
cat >"$T/bin/dumpsys" <<X
[ "\$1" = media_session ] && { cat "$T/media"; exit 0; }
echo "    versionCode=1 minSdk=29"; echo "    versionName=1.1.120.live-x"; echo "    versionName=old"
X
cat >"$T/bin/monkey" <<X
touch "$T/up"
X
cat >"$T/bin/pidof" <<X
[ -f "$T/up" ] && echo 4242 || exit 1
X
cat >"$D/frida-inject" <<X
#!/bin/sh
echo "args \$*"
case "\$*" in *tune.js*) echo tune >>"$T/order"; [ -f "$T/slow" ] && { trap 'exit 0' TERM; while :; do sleep 0.2; done; }; [ -f "$T/untuned" ] && { echo "Unable to tune"; exit 1; }; echo "engine tuned"; trap 'sleep 0.5; echo gone >>"$T/order"; exit 0' TERM; while :; do sleep 0.2; done;; *) echo menu >>"$T/order";; esac
[ -f "$T/fail" ] && { echo "Unable to attach"; exit 1; }
trap 'sleep 1; echo bye; exit 0' TERM
case "\$*" in *'"check":true'*) echo "MISSING VRRig: fps"; echo "check done with 1 missing";; *) echo "ready so hold Y";; esac
while :; do sleep 0.2; done
X
cat >"$T/bin/cmd" <<X
echo "\$*" >>"$T/keys"
X
cat >"$T/bin/app_process" <<X
[ "\$CLASSPATH" = $W/cover.dex ] && [ -f "\$CLASSPATH" ] || exit 3
echo "\$*" >>"$T/covers"; sleep 0.7; echo "cover \$3" >"\$4"
X
cat >"$T/media" <<X
MEDIA SESSION SERVICE (dumpsys media_session)
  Sessions Stack - have 1 sessions:
    MediaSession com.spotify.music/MediaSession/1 (userId=0)
      ownerPid=1, ownerUid=1, userId=0
      package=com.spotify.music
      launchIntent=secret stuff
      active=true
      state=PlaybackState {state=PLAYING(3), position=1, buffered position=0, speed=1.0, updated=1, actions=1, custom actions=[], active item id=-1, error=null}
      metadata: size=9, description=Monke Song, DJ Ape, Album
X
G=/data/media/0/Android/data/com.AnotherAxiom.GorillaTag/files; sleep 600 & GAME=$!
# Your own capes. An old link in the folder of the game must never get written through.
mkdir -p "$G" "$D/capes" "$D/skies" "$D/sounds"; echo boom1 >"$D/sounds/vine boom.MP3"; echo wav1 >"$D/sounds/bruh.wav"; echo no >"$D/sounds/pic.png"; echo sky1 >"$D/skies/beach day.jpg"; echo no >"$D/skies/a.gif"; echo png1 >"$D/capes/my dog.PNG"; echo jpg1 >"$D/capes/a|b \$(touch oops).jpeg"; echo no >"$D/capes/notes.txt"; echo safe >"$T/safe"; ln -s "$T/safe" "$G/libpaste-cape-0.jpg"; echo old >"$G/libpaste-cape-9.png"; ln -s "$T/safe" "$D/capes/link.png"; head -c 12000001 /dev/zero >"$D/capes/huge.png"
sed -i "s/echo 4242/echo $GAME/" "$T/bin/pidof"
chmod +x "$T"/bin/*; export PATH="$T/bin:$PATH"; r() { mksh "$D/run-android.sh" "$@"; }
r check | tee "$T/o"; [ -L "$G/libpaste-cape-0.jpg" ]; grep -q "check done" "$T/o"; grep -q "MISSING VRRig: fps" "$T/o"; [ ! -f $W/pid ]
grep -q '"check":true,"game":"1.1.120.live-x"' "$D/libpaste.log"
[ "$(cat "$T/order")" = menu ]; : >"$T/order"
r | tee "$T/o"; grep -q "V2 is running" "$T/o"; P=$(cat $W/pid); kill -0 $P
# The settings for the script engine go in first and that injector is gone before the menu comes.
[ "$(tr '\n' ' ' <"$T/order")" = "tune gone menu " ]; ! grep -q "speed up" "$T/o"; node --check $W/tune.js; grep -q "'--single-threaded --no-flush-bytecode'" $W/tune.js
grep -q "Found 2 of your own capes" "$T/o"; grep -q "huge.png is too big" "$T/o"; [ "$(cat "$T/safe")" = safe ]; [ "$(ls "$G" | grep -c cape)" = 3 ]; [ "$(cat "$G/libpaste-capes.txt")" = 'libpaste-cape-0.jpg|a b $(touch oops)
libpaste-cape-1.png|my dog' ]; [ "$(cat "$G/libpaste-cape-0.jpg" "$G/libpaste-cape-1.png")" = "jpg1
png1" ]; [ ! -L "$G/libpaste-cape-0.jpg" ]; rm -r "$D/capes"
grep -q "Found 1 of your own skies" "$T/o"; [ "$(cat "$G/libpaste-skies.txt")" = "libpaste-sky-0.jpg|beach day" ]; [ "$(cat "$G/libpaste-sky-0.jpg")" = sky1 ]; rm -r "$D/skies"
grep -q "Found 2 of your own sounds" "$T/o"; [ "$(cat "$G/libpaste-sounds.txt")" = "libpaste-sound-0.wav|bruh
libpaste-sound-1.mp3|vine boom" ]; [ "$(cat "$G/libpaste-sound-1.mp3")" = boom1 ]; rm -r "$D/sounds"
sed -n 's/.*-P //p' "$D/libpaste.log" | head -1 | node -e 'const p=JSON.parse(require("fs").readFileSync(0,"utf8")); if (p.discord!=="https://dsc.gg/libpaste"||p.check!==false||p.game!=="1.1.120.live-x") process.exit(7)'
r >"$T/o"; ! kill -0 $P 2>/dev/null; P=$(cat $W/pid); kill -0 $P; ! grep -q capes "$T/o"; [ "$(ls "$G" | grep -c cape)" = 0 ]
# The music helper answers while someone asks and only knows three buttons.
M=$(cat $W/music.pid); kill -0 $M; mkdir -p "$G"; echo waiting >"$G/libpaste-music.txt"; : >"$T/keys"
echo "1 0 none" >"$G/libpaste-music.cmd"; sleep 3.5
grep -q "^LIBPASTE MUSIC 1" "$G/libpaste-music.txt"; grep -q "^END MUSIC" "$G/libpaste-music.txt"; grep -q "Monke Song, DJ Ape" "$G/libpaste-music.txt"; ! grep -q "secret" "$G/libpaste-music.txt"; [ ! -s "$T/keys" ]; sed -n 2p "$G/libpaste-music.txt" | grep -qE '^clock=[0-9]+\.[0-9]+$'; [ ! -e "$T/covers" ]
# Every new number gets exactly one picture and nothing else in that place ever runs.
echo waiting >"$G/libpaste-cover.bin"; echo "1 0 none 1" >"$G/libpaste-music.cmd"; sleep 1.9; [ "$(cat "$G/libpaste-cover.bin")" = "cover 1" ]; echo "1 0 none 2" >"$G/libpaste-music.cmd"; sleep 0.7; echo "1 0 none 3" >"$G/libpaste-music.cmd"; sleep 2.4; echo '1 0 none $(touch /tmp/oops)' >"$G/libpaste-music.cmd"; sleep 0.9; echo '1 0 none 4;5' >"$G/libpaste-music.cmd"; sleep 0.9
[ "$(cat "$G/libpaste-cover.bin")" = "cover 3" ]; [ "$(cat "$T/covers")" = "/system/bin gg.libpaste.cover.Cover 1 $G/libpaste-cover.bin
/system/bin gg.libpaste.cover.Cover 2 $G/libpaste-cover.bin
/system/bin gg.libpaste.cover.Cover 3 $G/libpaste-cover.bin" ]; [ ! -e /tmp/oops ]
echo keep >"$T/pic"; rm "$G/libpaste-cover.bin"; ln -s "$T/pic" "$G/libpaste-cover.bin"; echo "1 0 none 6" >"$G/libpaste-music.cmd"; sleep 1.6; [ "$(cat "$T/pic")" = keep ]; [ "$(grep -c . "$T/covers")" = 3 ]
echo "2 1 next" >"$G/libpaste-music.cmd"; sleep 1.2; echo '3 2 $(touch /tmp/oops)' >"$G/libpaste-music.cmd"; sleep 1.2; echo "4 3 next; reboot" >"$G/libpaste-music.cmd"; sleep 1.2; echo "x y next" >"$G/libpaste-music.cmd"; sleep 2.5; echo "5 4 play-pause" >"$G/libpaste-music.cmd"; sleep 2.5
[ "$(cat "$T/keys")" = "media_session dispatch next
media_session dispatch play-pause" ]; [ ! -e /tmp/oops ]
# It never writes through a link.
echo mine >"$T/other"; rm "$G/libpaste-music.txt"; ln -s "$T/other" "$G/libpaste-music.txt"; echo "6 4 none" >"$G/libpaste-music.cmd"; sleep 2.5; [ "$(cat "$T/other")" = mine ]; rm -rf /data/media/0/Android/data/com.AnotherAxiom.GorillaTag
r stop | grep -q Stopped; ! kill -0 $P 2>/dev/null; sleep 0.3; ! kill -0 $M 2>/dev/null; [ ! -f $W/music.pid ]; grep -q bye "$D/libpaste.log"; r stop | grep -q "not running"
# A leftover from the first version gets stopped and other programs never do.
mkdir -p /data/local/tmp/nova; cp "$D/frida-inject" /data/local/tmp/nova/frida-inject; chmod 755 /data/local/tmp/nova/frida-inject; /data/local/tmp/nova/frida-inject >/dev/null & O=$!; echo $O >/data/local/tmp/nova/pid
sleep 60 & S=$!; echo $S >$W/pid
r | tee "$T/o"; grep -q "old Nova" "$T/o"; ! kill -0 $O 2>/dev/null; kill -0 $S; kill $S; r stop >/dev/null
# Without the settings the menu starts anyway and one that never answers gets stopped.
touch "$T/untuned"; r >"$T/o"; grep -q "runs like before" "$T/o"; grep -q "V2 is running" "$T/o"; rm "$T/untuned"; touch "$T/slow"; r >"$T/o"; grep -q "runs like before" "$T/o"; grep -q "V2 is running" "$T/o"; rm "$T/slow"; ! pgrep -f "tune.j[s]" >/dev/null
touch "$T/fail"; if r >"$T/o"; then exit 9; fi; grep -q "Unable to attach" "$T/o"; rm "$T/fail"
rm "$D/libpaste.js"; if r >"$T/o"; then exit 9; fi; grep -q "libpaste.js is missing" "$T/o"
if r nonsense >"$T/o"; then exit 9; fi; grep -q "Use run or check" "$T/o"
if r music >"$T/o"; then exit 9; fi; grep -q "Use run or check" "$T/o"
kill $GAME
echo "runner checks passed"
