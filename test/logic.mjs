// Runs everything that does not need a real engine against the pretend game.
import { build } from "esbuild";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { fileURLToPath, pathToFileURL } from "url";
const here = name => fileURLToPath(new URL(name, import.meta.url));
const fake = { name: "fake", setup(b) { b.onResolve({ filter: /\/(il2|unity)\.ts$/ }, () => ({ path: here("./fake.ts") })); } };
const out = `${mkdtempSync(`${tmpdir()}/libpaste-`)}/cases.mjs`;
await build({ entryPoints: [here("./cases.ts")], bundle: true, format: "esm", outfile: out, plugins: [fake], logLevel: "error" });
await import(pathToFileURL(out).href);
