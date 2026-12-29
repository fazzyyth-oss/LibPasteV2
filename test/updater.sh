# Runs the updater of the app against a fake GitHub on this computer.
set -e
cd "$(dirname "$0")/.."; T=$(mktemp -d)
curl -fsSL -o "$T/json.jar" https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar
mkdir -p "$T/src/gg/libpaste/launcher"; cp apk/src/gg/libpaste/launcher/Updater.java test/UpdaterTest.java "$T/src/gg/libpaste/launcher/"
javac -nowarn -cp "$T/json.jar" -d "$T/out" "$T"/src/gg/libpaste/launcher/*.java
java -cp "$T/json.jar:$T/out" gg.libpaste.launcher.UpdaterTest
