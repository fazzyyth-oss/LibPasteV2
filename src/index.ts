import { Client } from "./client.ts";
import { GorillaTag } from "./game.ts";
import { hookFrames, report } from "./hooks.ts";
import { attempt, letGo, log } from "./il2.ts";

/** Comes from run-android.sh. */
interface Params { discord?: string; check?: boolean; game?: string }

const DISCORD = "https://dsc.gg/libpaste";
let stop: (() => Promise<void>) | null = null;

function start(params: Params) {
  let client: Client | null = null, file = "", stopping: (() => void) | null = null;
  const unhook = hookFrames(() => {
    if (stopping) { const done = stopping; stopping = null; attempt("clean up", () => client?.stop()); letGo(); client = null; done(); return; }
    // Built on the first frame because it asks Unity for paths and that belongs on the main thread.
    if (!client) {
      if (!stop) return;
      const folder = Il2Cpp.application.dataPath;
      file = `${folder}/libpaste.json`;
      client = new Client(new GorillaTag(), {
        discord: params.discord || DISCORD, game: params.game || attempt("game version", () => Il2Cpp.application.version) || "?", unity: Il2Cpp.unityVersion, load: () => load(file),
        save: json => { attempt("save settings", () => File.writeAllText(file, json)); },
        files: { bytes: name => { try { return new Uint8Array(File.readAllBytes(`${folder}/${name}`)); } catch { return undefined; } }, read: name => load(`${folder}/${name}`), write: (name, text) => { attempt(`write ${name}`, () => File.writeAllText(`${folder}/${name}`, text)); } },
        sleep: ms => Thread.sleep(ms / 1000),
      });
    }
    client.frame();
  });
  // Objects can only be removed on the main thread so this waits for the next frame.
  stop = () => new Promise<void>(resolve => {
    stop = null;
    const done = () => { unhook(); resolve(); };
    stopping = done;
    setTimeout(done, 1500);
  });
}

function load(file: string): string | undefined {
  try { return File.readAllText(file); } catch { /* it is missing or has a broken letter */ }
  try { return Array.from(new Uint8Array(File.readAllBytes(file)), b => (b < 128 ? String.fromCharCode(b) : "?")).join(""); } catch { return undefined; }
}

rpc.exports = {
  init(_stage: string, params: Params = {}) {
    const flags = (() => { try { return Module.getGlobalExportByName("getenv") ? new NativeFunction(Module.getGlobalExportByName("getenv"), "pointer", ["pointer"])(Memory.allocUtf8String("FRIDA_V8_EXTRA_FLAGS")).readUtf8String() : null; } catch { return null; } })();
    log(`script loaded and waiting for the game (engine ${Script.runtime} ${flags ? "tuned" : "normal"})`);
    Il2Cpp.perform(() => {
      report(params.game || "?");
      if (params.check) return;
      start(params);
      log("ready so hold Y on the left controller");
    }).catch(e => log(`! start failed: ${e?.stack ?? e}`));
  },
  /** Runs when the script gets stopped. */
  dispose() { return stop?.(); },
};
