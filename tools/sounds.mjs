// Puts every MP3 in tools/sounds into the menu under its file name: node tools/sounds.mjs   Needs ffmpeg.
import { execFileSync } from "child_process";
import { readdirSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
const dir = fileURLToPath(new URL("./sounds/", import.meta.url)), all = readdirSync(dir).filter(f => f.endsWith(".mp3")).sort();
const out = all.map(f => {
  // Windows has no ? in file names so it is written as %3F.
  const name = decodeURIComponent(f.slice(0, -4));
  if (name.length > 60) throw new Error(`${name} is too long`);
  const data = execFileSync("ffmpeg", ["-loglevel", "error", "-i", dir + f, "-t", "600", "-map", "0:a", "-map_metadata", "-1", "-ac", "1", "-ar", "24000", "-b:a", "64k", "-f", "mp3", "-"], { maxBuffer: 1e8 });
  return `  [${JSON.stringify(name)}, "${data.toString("base64")}"],`;
});
writeFileSync(new URL("../src/builtin.ts", import.meta.url), `// Made by tools/sounds.mjs.\nexport const BUILTIN: [name: string, mp3: string][] = [\n${out.join("\n")}\n];\n`);
