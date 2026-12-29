#!/system/bin/sh
# Prints the part of the menu log that helps to find a problem.
for d in /data/media/0/Download/libpaste/libpaste /data/media/0/Download/libpaste; do
  [ -f "$d/libpaste.log" ] || continue
  echo "== things to know"
  grep -E "mute|branches|time is|cape|sky|skies|map light|light class|boards|sound pack|big things|map with|engine|tuned|fast calls|lidar|music|cover|song picture|!|unity |MISSING" "$d/libpaste.log" | tail -n 40 | cut -c1-300
  echo "== last lines"
  tail -n 12 "$d/libpaste.log" | cut -c1-300
  exit 0
done
echo "There is no log yet. Launch the game first."
