#!/system/bin/sh
# The LibPaste app runs this as root. It puts the files in Download and hands over to run-android.sh.
#   go.sh <folder with the files from the app> <the injector> run|stop
PACK=${1:?}
INJECTOR=${2:?}
MODE=${3:?}
STATUS="$PACK/status.txt"
LOCK=/data/local/tmp/libpaste-app.pid

# Two presses in a row must not start two menus.
old=$(cat "$LOCK" 2>/dev/null)
[ -n "$old" ] && [ "$old" != $$ ] && grep -q "go.sh" "/proc/$old/cmdline" 2>/dev/null && exit 0
echo $$ >"$LOCK"

# Android pauses everything that belongs to an app in the background. The menu has to keep going while you play.
for c in /acct /dev/cg2_bpf /sys/fs/cgroup; do
  [ -f "$c/cgroup.procs" ] && echo $$ >"$c/cgroup.procs"
done 2>/dev/null

exec >"$STATUS" 2>&1
finish() { rm -f /data/local/tmp/libpaste-app.pid; echo "@done $1"; exit "$1"; }

# Keeps using the folder that is already there so your capes stay.
BASE=/data/media/0/Download
DIR="$BASE/libpaste/libpaste"
[ ! -f "$DIR/run-android.sh" ] && [ -f "$BASE/libpaste/run-android.sh" ] && DIR="$BASE/libpaste"

echo "[LibPaste] Getting the files ready..."
mkdir -p "$DIR/capes" "$DIR/skies" "$DIR/sounds" || { echo "[LibPaste] Could not make the folder in Download."; finish 1; }
put() {
  cmp -s "$1" "$DIR/$2" && return 0
  # A half copied file never takes the place of a good one.
  cp "$1" "$DIR/$2.new" && mv -f "$DIR/$2.new" "$DIR/$2" && return 0
  rm -f "${DIR:?}/${2:?}.new"
  echo "[LibPaste] Could not copy $2. Is the storage full?"
  finish 1
}
put "$INJECTOR" frida-inject
for f in "$PACK/files"/*; do put "$f" "${f##*/}"; done
own=$(stat -c %u:%g "$BASE" 2>/dev/null)
[ -n "$own" ] && chown "$own" "$BASE/libpaste" "$DIR" "$DIR/capes" "$DIR/skies" "$DIR/sounds" "$DIR/frida-inject" 2>/dev/null
[ -n "$own" ] && for f in "$PACK/files"/*; do chown "$own" "$DIR/${f##*/}"; done 2>/dev/null

sh "$DIR/run-android.sh" "$MODE" </dev/null
finish $?
