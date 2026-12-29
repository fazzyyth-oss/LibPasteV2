// Turns tools/minimp3/minimp3.h into C code that Frida can build: node tools/mp3.mjs   Needs gcc.
// minimp3 is public domain (CC0): https://github.com/lieff/minimp3
import { execFileSync } from "child_process";
import { readFileSync, writeFileSync } from "fs";
const head = readFileSync(new URL("./minimp3/minimp3.h", import.meta.url), "utf8").replace(/^#include.*$/gm, "");
const flags = ["-E", "-P", "-x", "c", "-U__GNUC__", "-U__clang__", ..."MINIMP3_IMPLEMENTATION MINIMP3_NO_SIMD MINIMP3_ONLY_MP3".split(" ").map(d => `-D${d}`), "-"];
const code = execFileSync("gcc", flags, { input: head }).toString();
if (/__asm|__builtin|_mm_|arm_neon/.test(code)) throw new Error("something in there only works on one kind of chip");
writeFileSync(new URL("../src/mp3c.ts", import.meta.url), `// Made by tools/mp3.mjs out of minimp3 (public domain).\nexport const MP3 = ${JSON.stringify(code.replace(/^\s+/gm, ""))};\n`);
