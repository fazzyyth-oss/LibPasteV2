# Runs the script that installs an update under Android's shell with a fake Android.
set -e
T=$(mktemp -d); mkdir "$T/bin"; export PATH="$T/bin:$PATH" T
printf 'echo "$*" >"$T/args"; cat >"$T/got"; cat "$T/answer"\n' >"$T/bin/pm"; printf 'echo "$*" >"$T/opened"\n' >"$T/bin/am"; chmod +x "$T"/bin/*
echo "a new app" >"$T/a b.apk"; : >"$T/result"; echo Success >"$T/answer"; mksh apk/update.sh "$T/a b.apk" "$T/result"
[ "$(cat "$T/args")" = "install -r -S 10" ]; [ "$(cat "$T/got")" = "a new app" ]; grep -q launcher/.Main "$T/opened"; [ ! -e "$T/a b.apk" ]; [ "$(cat "$T/result")" = "@done" ]
rm "$T/opened"; echo "a new app" >"$T/a b.apk"; : >"$T/result"; echo "Failure [NO]" >"$T/answer"; mksh apk/update.sh "$T/a b.apk" "$T/result"
grep -q "Failure" "$T/result"; grep -q "@done" "$T/result"; [ ! -e "$T/opened" ]; echo "update script ok"
