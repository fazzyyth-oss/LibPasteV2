// Puts the pictures in tools/capes into src/capepics.ts. They have to be 288 by 384 with a colour list and 8 bits:
// convert in.png -resize 288x384! -colors 128 -define png:bit-depth=8 -define png:color-type=3 tools/capes/name.png
import { readdirSync, readFileSync, writeFileSync } from "fs";
const out = ["// Made by tools/capes.mjs so do not edit it by hand.", "export const PICS: Record<string, string> = {"];
for (const f of readdirSync("tools/capes").filter(f => f.endsWith(".png")).sort()) {
  const b = readFileSync(`tools/capes/${f}`);
  if (b[24] !== 8 || b[25] !== 3 || b[28]) throw new Error(`${f} has to be a PNG with a colour list and 8 bits`);
  // Only the parts that hold the picture.
  const keep = [b.subarray(0, 8)];
  for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i) + 12; if (["IHDR", "PLTE", "IDAT", "IEND"].includes(b.toString("latin1", i + 4, i + 8))) keep.push(b.subarray(i, i + n)); i += n; }
  out.push(`  ${f.slice(0, -4)}: "${Buffer.concat(keep).toString("base64")}",`);
}
writeFileSync("src/capepics.ts", `${out.join("\n")}\n};\n`);
