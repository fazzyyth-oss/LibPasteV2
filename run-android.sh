#!/system/bin/sh
# LibPaste Client V2 for a rooted Quest. No PC needed.
#
#   su -c "sh '/storage/emulated/0/Download/libpaste/run-android.sh'"         start the menu
#   su -c "sh '/storage/emulated/0/Download/libpaste/run-android.sh' check"   only test what works
#   su -c "sh '/storage/emulated/0/Download/libpaste/run-android.sh' stop"    turn it off

# Pictures in the capes folder next to this file become your own capes and 360 pictures in the skies folder become skies. Only you see those. MP3 and WAV files in the sounds folder go on the soundboard.

# Where the Discord button goes.
DISCORD="https://dsc.gg/libpaste"
# Two settings of Frida's script engine. Inside of a game it never gets to use its fast code and keeps every try in memory until these are on. Empty leaves it alone.
ENGINE="--single-threaded --no-flush-bytecode"

DIR=$(cd "$(dirname "$0")" && pwd)
WORK=/data/local/tmp/libpaste
LOG="$DIR/libpaste.log"
MODE=${1:-run}
SELF="$DIR/$(basename "$0")"

say() { echo "[LibPaste] $*"; }
die() { say "$*"; exit 1; }

case "$MODE" in run|check|stop) ;; music) [ $# = 4 ] || die "Use run or check or stop." ;; *) die "Use run or check or stop." ;; esac
[ "$(id -u)" = 0 ] || die "This needs root. Run it with su."
mkdir -p "$WORK" || die "Could not create $WORK"

# Gets the picture of a new song for the Music Watch. Android has a tiny program for that in cover.dex because the shell cannot see pictures.
# It only asks this headset and never goes online and it is gone again after a second.
cover() { # NUMBER FILE
  [ -f "$WORK/cover.dex" ] && [ -f "$2" ] && [ ! -L "$2" ] || return 0
  low=; command -v nice >/dev/null 2>&1 && low="nice -n 10"
  CLASSPATH="$WORK/cover.dex" $low app_process /system/bin gg.libpaste.cover.Cover "$1" "$2" >"$WORK/cover.log" 2>&1 </dev/null
}

# Your own files. Every PNG and JPG in the folder or every MP3 and WAV for the soundboard goes to the game under a plain name next to a list with the real names.
pictures() { # FOLDER NAME MAX
  FOUND=0
  for g in "/data/media/0/Android/data/$PKG/files" "/storage/emulated/0/Android/data/$PKG/files" ""; do [ -d "$g" ] && break; done
  [ -n "$g" ] || return 0
  # Old ones go first so nothing ever gets written through a link.
  rm -f "$g"/libpaste-"$2"-*.png "$g"/libpaste-"$2"-*.jpg "$g"/libpaste-"$2"-*.mp3 "$g"/libpaste-"$2"-*.wav "$g/libpaste-$1.txt"
  own=$(stat -c %u:%g "$g" 2>/dev/null)
  n=0
  for f in "$DIR/$1"/*; do
    case "$f" in *.[pP][nN][gG]) e=png ;; *.[jJ][pP][gG]|*.[jJ][pP][eE][gG]) e=jpg ;; *.[mM][pP]3) e=mp3 ;; *.[wW][aA][vV]) e=wav ;; *) continue ;; esac
    case "$2$e" in soundmp3|soundwav|capepng|capejpg|skypng|skyjpg) ;; *) continue ;; esac
    [ -f "$f" ] && [ ! -L "$f" ] && [ $n -lt "$3" ] || continue
    limit=12000000; [ "$2" = sound ] && limit=100000000
    [ "$(stat -c %s "$f" 2>/dev/null || echo 0)" -le "$limit" ] || { say "${f##*/} is too big for a $2."; continue; }
    cp "$f" "$g/libpaste-$2-$n.$e" 2>/dev/null || continue
    name=${f##*/}
    printf '%s|%s\n' "libpaste-$2-$n.$e" "$(printf '%s' "${name%.*}" | tr '\n|' '  ')" >>"$g/libpaste-$1.txt"
    n=$((n + 1))
  done
  FOUND=$n
  [ $n = 0 ] && return 0
  chmod 664 "$g/libpaste-$1.txt" "$g/libpaste-$2-"* 2>/dev/null
  [ -n "$own" ] && chown "$own" "$g/libpaste-$1.txt" "$g/libpaste-$2-"* 2>/dev/null
  say "Found $n of your own $1."
}

# Runs next to the menu for the Music Player. It asks Android what is playing and hands the answer to the menu.
# The menu writes a number that goes up while it wants to know and the number of the last button press and its name. The last number goes up when it wants a picture.
# Only the three names below ever do something no matter what else is in that file.
# It also rescans the sounds folder when the Soundboard asks for it through libpaste-sounds.cmd.
music() {
  pkg=$1; game=$2; inj=$3; last=; ran=; still=0; turn=0; got=0; art=; slast=
  while kill -0 "$game" 2>/dev/null && kill -0 "$inj" 2>/dev/null; do
    sbeat=; sdir=
    for d in "/data/media/0/Android/data/$pkg/files" "/storage/emulated/0/Android/data/$pkg/files" "/data/data/$pkg/files"; do
      [ -f "$d/libpaste-sounds.cmd" ] && { read -r sbeat <"$d/libpaste-sounds.cmd"; sdir=$d; break; }
    done 2>/dev/null
    case "$sbeat" in
      ''|*[!0-9]*) ;;
      *)
        if [ "$sbeat" != "$slast" ]; then
          slast=$sbeat
          PKG=$pkg
          pictures sounds sound 20 >/dev/null 2>&1
          printf '%s %s\n' "$sbeat" "${FOUND:-0}" >"$sdir/libpaste-sounds-status.txt" 2>/dev/null
        fi
        ;;
    esac
    beat=; id=; word=; want=
    for d in "/data/media/0/Android/data/$pkg/files" "/storage/emulated/0/Android/data/$pkg/files" "/data/data/$pkg/files"; do
      [ -f "$d/libpaste-music.cmd" ] && { read -r beat id word want <"$d/libpaste-music.cmd"; break; }
    done 2>/dev/null
    case "$beat$id" in ''|*[!0-9]*) word=off ;; esac
    case "$want" in ''|*[!0-9]*|?????????*) want=0 ;; esac
    if [ "$beat" = "$last" ]; then still=$((still + 1)); else still=0; last=$beat; fi
    # Nobody wants to know right now so this sleeps to save battery.
    if [ "$word" = off ] || [ $still -gt 25 ]; then sleep 2; continue; fi
    if [ -n "$ran" ] && [ "$id" != "$ran" ]; then
      case "$word" in
        play-pause) key=85 ;; next) key=87 ;; previous) key=88 ;; *) key= ;;
      esac
      [ -n "$key" ] && { cmd media_session dispatch "$word" >/dev/null 2>&1 || input keyevent $key >/dev/null 2>&1; turn=1; }
    fi
    ran=$id
    # One picture at a time.
    if [ "$want" != 0 ] && [ "$want" != "$got" ] && { [ -z "$art" ] || ! kill -0 "$art" 2>/dev/null; }; then got=$want; cover "$want" "$d/libpaste-cover.bin" & art=$!; fi
    if [ $turn -le 0 ]; then
      turn=4
      # The menu made this file so the game is allowed to read it. It never writes through a link.
      [ -f "$d/libpaste-music.txt" ] && [ ! -L "$d/libpaste-music.txt" ] && {
        echo "LIBPASTE MUSIC $beat"
        read -r up rest </proc/uptime && echo "clock=$up"
        dumpsys media_session 2>/dev/null | grep -E '^ *(package=|active=|state=PlaybackState|metadata:)' | head -n 60 | cut -c1-600
        echo "END MUSIC"
      } >"$d/libpaste-music.txt"
    fi
    turn=$((turn - 1))
    sleep 0.4 2>/dev/null || sleep 1
  done
}

if [ "$MODE" = music ]; then music "$2" "$3" "$4"; exit 0; fi

# Only ever stops an injector that this script started. The menu removes itself from the game first.
stop_old() {
  helper=$(cat "$1/music.pid" 2>/dev/null)
  rm -f "$1/music.pid"
  [ -n "$helper" ] && grep -q "run-android" "/proc/$helper/cmdline" 2>/dev/null && kill "$helper" 2>/dev/null
  old=$(cat "$1/pid" 2>/dev/null)
  rm -f "$1/pid"
  [ -n "$old" ] || return 1
  grep -q "$1/frida-inject" "/proc/$old/cmdline" 2>/dev/null || return 1
  kill "$old" 2>/dev/null
  n=0
  while kill -0 "$old" 2>/dev/null && [ $n -lt 5 ]; do sleep 1; n=$((n + 1)); done
  return 0
}

if [ "$MODE" = stop ]; then
  if stop_old "$WORK"; then say "Stopped."; else say "It was not running."; fi
  exit 0
fi

for f in frida-inject libpaste.js; do
  [ -f "$DIR/$f" ] || die "$f is missing. Keep all the files in the same folder."
done

PKG=$(pm list packages 2>/dev/null | sed 's/^package://' | grep -i '^com.AnotherAxiom.GorillaTag$' | head -n 1)
[ -n "$PKG" ] || die "The real Gorilla Tag is not installed."
VERSION=$(dumpsys package "$PKG" 2>/dev/null | sed -n 's/^ *versionName=\([A-Za-z0-9._-]*\).*/\1/p' | head -n 1)

stop_old "$WORK"
# The first version was called Nova. Two menus at once would fight over the same button.
stop_old /data/local/tmp/nova && say "Stopped the old Nova menu."

# Download is mounted without permission to run programs so they get copied out first.
cmp -s "$DIR/frida-inject" "$WORK/frida-inject" || cp "$DIR/frida-inject" "$WORK/frida-inject" || die "Copy failed. Is the storage full?"
cp "$DIR/libpaste.js" "$WORK/libpaste.js" || die "Copy failed. Is the storage full?"
chmod 755 "$WORK/frida-inject"
# Only for the pictures of songs. Everything else works without it.
[ -f "$DIR/cover.dex" ] && cp "$DIR/cover.dex" "$WORK/cover.dex" && chmod 644 "$WORK/cover.dex"

PID=$(pidof "$PKG" | cut -d' ' -f1)
if [ -z "$PID" ]; then
  say "Starting Gorilla Tag..."
  monkey -p "$PKG" -c com.oculus.intent.category.VR 1 >/dev/null 2>&1 ||
    monkey -p "$PKG" 1 >/dev/null 2>&1 || say "Could not open it so please open the game yourself."
  i=0
  while [ -z "$PID" ] && [ $i -lt 90 ]; do
    sleep 1
    i=$((i + 1))
    PID=$(pidof "$PKG" | cut -d' ' -f1)
  done
  [ -n "$PID" ] || die "The game never started."
  # The engine needs a moment before anything can hook into it.
  sleep 8
fi

[ "$MODE" = check ] || { pictures capes cape 20; pictures skies sky 12; pictures sounds sound 20; }

# The settings have to be there before the menu comes so a tiny script goes first. The menu starts without them when that does not work.
tune() {
  printf '%s\n' 'const set = new NativeFunction(Module.getGlobalExportByName("setenv"), "int", ["pointer", "pointer", "int"]);' \
    "console.log(set(Memory.allocUtf8String('FRIDA_V8_EXTRA_FLAGS'), Memory.allocUtf8String('$ENGINE'), 1) === 0 ? 'engine tuned' : 'no');" >"$WORK/tune.js"
  : >"$WORK/tune.log"
  "$WORK/frida-inject" -p "$PID" -s "$WORK/tune.js" -R qjs >"$WORK/tune.log" 2>&1 </dev/null &
  first=$!
  n=0
  while [ $n -lt 60 ] && kill -0 "$first" 2>/dev/null && ! grep -q "engine tuned" "$WORK/tune.log"; do sleep 0.1 2>/dev/null || { sleep 1; n=$((n + 9)); }; n=$((n + 1)); done
  # Two of them in the same game at once would be a mess so this one has to be gone first.
  kill "$first" 2>/dev/null
  n=0
  while kill -0 "$first" 2>/dev/null && [ $n -lt 50 ]; do sleep 0.1 2>/dev/null || { sleep 1; n=$((n + 9)); }; n=$((n + 1)); done
  grep -q "engine tuned" "$WORK/tune.log" || say "The speed up did not work so the menu runs like before."
}
[ -n "$ENGINE" ] && [ "$MODE" != check ] && tune

[ "$MODE" = check ] && { CHECK=true; DONE="check done"; } || { CHECK=false; DONE="ready so"; }
say "Injecting into $PKG $VERSION ($PID)..."
nohup "$WORK/frida-inject" -p "$PID" -s "$WORK/libpaste.js" -R v8 \
  -P "{\"discord\":\"$DISCORD\",\"check\":$CHECK,\"game\":\"$VERSION\"}" >"$LOG" 2>&1 </dev/null &
INJ=$!
echo "$INJ" >"$WORK/pid"

i=0
while [ $i -lt 60 ]; do
  if grep -q "$DONE" "$LOG" 2>/dev/null; then
    if [ "$MODE" = check ]; then
      grep -E 'MISSING|moved to|check done|unity |inputs ' "$LOG"
      stop_old "$WORK"
      say "Full log: $LOG"
    else
      nohup sh "$SELF" music "$PKG" "$PID" "$INJ" >/dev/null 2>&1 </dev/null &
      echo $! >"$WORK/music.pid"
      say "LibPaste Client V2 is running. Hold Y on the left controller."
    fi
    exit 0
  fi
  grep -q 'start failed' "$LOG" 2>/dev/null && break
  kill -0 "$INJ" 2>/dev/null || break
  sleep 1
  i=$((i + 1))
done

say "It did not start. Here is the end of the log:"
tail -n 15 "$LOG"
say "Full log: $LOG"
stop_old "$WORK"
exit 1
