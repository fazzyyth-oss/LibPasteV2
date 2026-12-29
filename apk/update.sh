#!/system/bin/sh
# The LibPaste app runs this as root to install its own update: update.sh <the new app> <file for the result>
APK=${1:?}
RESULT=${2:?}

# Android closes the app while it gets replaced and this has to live on.
for c in /acct /dev/cg2_bpf /sys/fs/cgroup; do
  [ -f "$c/cgroup.procs" ] && echo $$ >"$c/cgroup.procs"
done 2>/dev/null

# The system cannot read the folder of the app so it gets the file handed over.
out=$(pm install -r -S "$(stat -c %s "$APK")" <"$APK" 2>&1)
rm -f "$APK"
case "$out" in
  *Success*) am start -n gg.libpaste.launcher/.Main >/dev/null 2>&1 ;;
  *) echo "$out" >"$RESULT" ;;
esac
echo "@done" >>"$RESULT"
