// Draws the menu without a game so the look can be checked. Writes dist/preview.png and dist/preview-tags.png.
import { build } from "esbuild";
import { createRequire } from "module";
import { mkdirSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
const require = createRequire("/opt/");
const dir = mkdtempSync(`${tmpdir()}/libpaste-`);
mkdirSync("dist", { recursive: true });
// Nothing here runs inside a game so the part that talks to it is left out.
const fake = { name: "fake", setup(b) { b.onResolve({ filter: /\/(il2|unity)\.ts$/ }, () => ({ path: new URL("./fake.ts", import.meta.url).pathname })); } };
await build({ plugins: [fake], stdin: { contents: `export * from "./src/ui.ts"; export * from "./src/mods.ts"; export * from "./src/state.ts"; export * from "./src/tags.ts"; export * from "./src/hud.ts"; export * from "./src/theme.ts"; export { Mesh2D } from "./src/mesh.ts"; export { OWNERS, codeOf } from "./src/owners.ts"; export { Session } from "./src/session.ts"; export { Route } from "./src/route.ts"; export { SKINS, themeOf, skinOf } from "./src/skins.ts"; export { drawWheel } from "./src/wheel.ts"; export { drawOverlay } from "./src/overlay.ts";`, resolveDir: "." }, bundle: true, format: "esm", outfile: `${dir}/m.mjs`, logLevel: "error" });
const { Ui, createPages, parse, drawTag, Hud, palette, Mesh2D, Session, Route, SKINS, themeOf, drawWheel, drawOverlay, OWNERS, codeOf } = await import(`${dir}/m.mjs`);

const color = c => [...c.split(" ").map(n => n / 9), 1];
const player = (name, code, platform, sure, fps, extra = {}) => ({ key: name, id: `ID${name}`, rev: 1, name, color: color(code), code, local: false, host: false, platform: platform && { name: platform, sure }, fps, ping: 48, talking: false, muted: false, ...extra });
const players = [
  player("PIXELPASTE", "9 4 7", "Quest", true, 72, { local: true, muted: null }), player("SANDELS", "6 6 9", "Steam", true, 90, { talking: true, host: true }), player("GORILLA2319", "9 9 9", "Quest", true, 71),
  player("MRYELLOW", "9 9 0", "Quest", false, 58), player("ASH", "9 0 3", "PC", false, 120, { muted: true }), player("TUMEUT", "9 7 4", "Quest", true, 36), player("GORILLA5593", "9 0 0", null, false, 72), player("DAFT", "0 6 9", "Steam", true, 144),
];
const world = { can: f => f !== "battery", ping: () => 43, leafCount: () => ({ hidden: 0, busy: false }), rate: () => 72, rates: () => [60, 72, 80, 90, 120], players: () => players };
const room = { code: "JT98", players: 8, max: 10, priv: true, mode: "Casual", region: "US" };
const song = { title: "Banana Beats", artist: "DJ Monke", app: "Spotify", playing: true };
// What the checker could say about them.
const sign = (name, value, level, word) => ({ name, value, level, word }), mark = (name, kind) => ({ name, kind });
const found = { SANDELS: { marks: [], moves: [sign("Stuck to ASH", "31 s", 2)], faked: false, slow: false, secs: 90 }, ASH: { marks: [mark("ii Stupid Menu", "menu")], moves: [], faked: false, slow: false, secs: 90 }, MRYELLOW: { marks: [mark("Gorilla Shirts", "ok")], moves: null, faked: false, slow: false }, TUMEUT: { marks: [], moves: [], faked: false, slow: true, secs: 90 }, DAFT: { marks: [], moves: [sign("Same move again", "4 times", 1)], faked: false, slow: false, secs: 90 } };
const mk = (saved = {}) => {
  const s = parse(JSON.stringify(saved)); let ui;
  const now = () => Date.now();
  const { pages, groups } = createPages({ capes: { mine: [], show() {} }, skies: { mine: [] }, clips: { mine: ["Vine Boom", "Bruh"].map((name, i) => ({ id: `c${i}`, name })), playing: null, press() {}, title: n => n, turn: () => 0 }, lidar: { count: 18234, on: true, sweep() {}, clear() {} }, games: { status: "No game", active: null, place() {}, again: () => true, leave() {} }, check: key => found[key] ?? { marks: [], moves: [], faked: false, slow: false, secs: 80 }, hold: { moving: false, moved: true, toggle() {}, reset() {} }, knife() {}, home() {}, s, world, say: t => ui.say(t), players: () => players, room: () => room, typed: () => ui.query, join() {}, leave() {}, about: () => ({ game: "1.1.120", unity: "6000.3.10f1", cost: "0.40 ms", started: Date.now() - 754000 }), now, back() {}, practice: () => true, route: new Route(s, () => {}), farthest: () => 6.4, music: { song, helper: true, press: () => true }, session: Object.assign(new Session(now() - 754000), { rooms: 3, tagged: 5, meters: 1840, fastest: 9.2 }), perf: { rates: [60, 72, 80, 90, 120], level: "Everything on" }, fps: () => 72 });
  ui = new Ui(s, pages, { now, save() {}, leave() {}, discord() {}, close() {} }); ui.sort(groups); ui.fps = 72; ui.build(); return ui;
};
const views = [];
const snap = ui => { if (ui.dirty) ui.build(); ui.paintRings(0); ui.toast = null; ui.buildLive(); views.push([ui.fill, ui.rings, ui.live]); return ui; };
/** to:Trails goes to that page the way a finger would. */
const go = (ui, ...ids) => {
  for (const id of ids) {
    const page = id.startsWith("to:") ? id.slice(3) : null, group = page && ui.groups.find(g => g.pages.includes(page));
    const steps = !page ? [id] : ui.wide ? [`tab:${group.name}`, `page:${page}`] : [`home`, `item:group.${group.name}`, `item:page.${page}`];
    for (const step of steps) { if (!ui.hits.some(h => h.id === step) && step !== "home") throw new Error(`no ${step} on ${ui.page}`); ui.press(step); ui.build(); }
  }
  ui.flash = null; return ui;
};
const old = { told: true, seen: ["x"] };
snap(mk({ ...old, tags: true, fxButterflies: true, fxPet: true, sky: true }));
snap(go(mk({ ...old, fxButterflies: true, fxPet: true }), "item:group.Visuals"));
snap(go(mk({ ...old, music: true }), "item:group.Fun"));
snap(go(mk({ tags: true, favorites: ["tags.platform"] }), "to:Nametags"));
snap(go(mk({ theme: "Midnight" }), "to:Players"));
snap(go(mk({ theme: "Midnight" }), "to:Players", "item:player.SANDELS"));
snap(go(mk({ theme: "Sunset", time: 4 }), "to:World"));
snap(go(mk({ theme: "Mint" }), "to:Room"));
snap(go(mk({ theme: "Candy" }), "to:Themes"));
snap(go(mk({ theme: "Ocean", rooms: ["LIBPASTE", "JT98"] }), "to:Room", "next", "item:room.join", "key:M", "key:O", "key:D", "key:5"));
snap(go(mk({ theme: "Grape", tags: true }), "search", "key:C", "key:O"));
snap(go(mk({ theme: "RGB", dock: true }), "to:Settings"));
snap(go(mk({ theme: "Gold", hud: true, hudSpeed: true }), "to:HUD"));
snap(go(mk({ ...old, gun: true }), "to:Checker"));
snap(go(mk({ ...old, theme: "Ocean", lidar: true }), "to:Lidar"));
snap(mk({ theme: "Snow", hud: true }));
snap(go(mk({ ...old }), "to:Skies"));
snap(go(mk({ ...old, music: true }), "to:Music"));
snap(go(mk({ gun: true }), "to:Performance"));
snap(go(mk({}), "to:Trails"));
{ const M = 60000, n = Date.now(), v = [["JT98", 4, "", "ASH|SANDELS|TUMEUT"], ["MODS5", 38, "k", "BOB|LEA"], ["K7QX", 190, "p", "KIM"], ["RQ3W", 1600, "", ""], ["9XZT", 4500, "", "MAX"]].map(([c, m, h, p]) => [c, n - (m + 25) * M, n - m * M, h, "Infection", "US", p].join("\t")); snap(go(mk({ visits: v }), "to:Codes")); snap(go(mk({ visits: v }), "to:Codes", "item:code.JT98")); }

/** Real triangles with blended corner colours. That is how the headset draws it. */
const { chromium } = require("playwright");
const browser = await chromium.launch();
const shot = async (path, w, h, groups, scale = 2) => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale }), pos = [], col = [];
  for (const { x, y, k, meshes } of groups) for (const m of meshes) for (let i = 0; i < m.indices; i++) { const v = m.tris[i]; pos.push(((x + m.verts[v * 3] * k) / w) * 2 - 1, 1 - ((y - m.verts[v * 3 + 1] * k) / h) * 2); for (let c = 0; c < 4; c++) col.push(m.colors[v * 4 + c]); }
  const pack = a => Buffer.from(new Float32Array(a).buffer).toString("base64");
  await p.setContent(`<body style="margin:0"><canvas width="${w * scale}" height="${h * scale}" style="width:${w}px;height:${h}px;display:block"></canvas>`);
  await p.evaluate(([pos, col]) => {
    const f = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), g = document.querySelector("canvas").getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, pr = g.createProgram();
    g.attachShader(pr, sh(g.VERTEX_SHADER, "attribute vec2 p;attribute vec4 c;varying vec4 v;void main(){gl_Position=vec4(p,0.,1.);v=c;}")); g.attachShader(pr, sh(g.FRAGMENT_SHADER, "precision mediump float;varying vec4 v;void main(){gl_FragColor=v;}")); g.linkProgram(pr); g.useProgram(pr);
    const put = (n, a, s) => { g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, a, g.STATIC_DRAW); const l = g.getAttribLocation(pr, n); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, s, g.FLOAT, false, 0, 0); };
    const P = f(pos); put("p", P, 2); put("c", f(col), 4);
    g.clearColor(0.2, 0.25, 0.37, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA); g.drawArrays(g.TRIANGLES, 0, P.length / 2);
  }, [pack(pos), pack(col)]);
  await p.screenshot({ path }); await p.close();
};
const sides = [[["to:Visuals"], { fxButterflies: true, fxPet: true, favorites: ["fx.butterflies"] }], [["to:Players"]], [[], { ...old, tags: true }], [["to:Settings"]], [["to:Skies"], { ...old, sky: true, skyId: "blocks" }], [["to:Themes"]], [["to:Players", "item:player.SANDELS"]], [["to:Checker"], { ...old, gun: true }],
  [["search", "key:C", "key:O"]], [["to:Codes"], { visits: [`JT98\t1\t${Date.now() - 240000}\t\tInfection\tUS\tASH|SANDELS`, `MODS5\t1\t${Date.now() - 2400000}\tk\tInfection\tUS\tBOB`] }], [["to:Room", "item:room.join", "key:M", "key:5"], { rooms: ["LIBPASTE", "JT98"] }], [["to:Trails"], { dockColor: 1, fxTrail: true }], [["to:Lidar"], { ...old, dockColor: 1, theme: "Snow" }]];
const wides = sides.map(([ids, saved = {}]) => { const ui = mk({ dock: true, ...saved }); ui.wide = true; ui.build(); go(ui, ...ids); ui.hover(...(ids[0] === "to:Visuals" ? [100, 50] : [null])); ui.buildLive(); console.log(ids.join(" "), ui.fill.count, ui.rings.count, ui.live.count); return [ui.fill, ui.rings, ui.live]; });
const cols = 4, cw = 410, ch = 520, scale = +(process.env.SCALE ?? 2);
await shot("dist/preview.png", cols * cw, Math.ceil(views.length / cols) * ch, views.map((meshes, i) => ({ x: cw / 2 + (i % cols) * cw, y: ch / 2 + (i / cols | 0) * ch, k: 1, meshes })), scale);

await shot("dist/preview-dock.png", 2 * 1120, 7 * 740, wides.map((meshes, i) => ({ x: 560 + (i % 2) * 1120, y: 370 + (i / 2 | 0) * 740, k: 1, meshes })), 1);

const tags = [["LibPaste", {}, players[1]], ["LibPaste", { tagCode: true }, players[3]], ["Midnight", { tagColor: 1 }, players[4]], ["LibPaste", { tagBack: false }, players[7]], ["Ocean", { tagPlatform: false, tagFps: false }, players[2]], ["LibPaste", {}, players[6]], ["LibPaste", { tagCode: true }, players[5]], ["Gold", { tagColor: 2 }, players[0]]];
OWNERS.set(codeOf("owner"), {}); await shot("dist/preview-owner.png", 760, 340, [["LibPaste", { tagCode: true }, "FAZZY"], ["Ocean", {}, "OWNER TWO"], ["LibPaste", {}, "FRIEND"], ["Midnight", { tagBack: false }, "NO BACK"]].map(([theme, st, name], i) => ({ x: 190 + (i % 2) * 380, y: 100 + (i >> 1) * 160, k: 1.5, meshes: [drawTag(new Mesh2D(), { ...players[1], name, id: i === 2 ? "x" : "owner", client: i === 2 ? { version: "3.8", cape: null } : null }, parse(JSON.stringify({ theme, ...st })), palette(theme, 1))] })), scale);
const hud = new Hud(), t0 = 1000; hud.notify("SANDELS joined", "good", t0); hud.notify("ASH left", "bad", t0);
const hudMesh = hud.draw({ stats: ["72 FPS", "43 ms", "5:31 PM"], mods: ["Nametags", "Platform Checker", "FPS Checker", "Talking Icon", "Join Alerts", "Night Time"], timer: "1:23.4", route: { time: "0:12.40", sub: "Best 0:11.90" }, jump: "6.4 m far   1.8 m high", song: "Banana Beats by DJ Monke" }, palette("LibPaste", 1), t0 + 1000);
await shot("dist/preview-tags.png", 1000, 780, [...tags.map(([theme, st, p], i) => ({ x: 135 + (i % 4) * 243, y: 60 + (i / 4 | 0) * 90, k: 1, meshes: [drawTag(new Mesh2D(), p, parse(JSON.stringify({ theme, ...st })), palette(theme, 1))] })), { x: 500, y: 490, k: 1, meshes: [hudMesh] }], scale);

// The kill feed alone and below the mod list and next to a long bar.
const kill = (by, who, icon = 0, mine = false, you = false) => ({ by, who, icon, mine, you, at: 0 }), feed = [kill("You", "FAZZY", 1, true), kill("SANDELS", "GORILLA2319"), kill("You", "ASH", 2, true), kill("KLIFF", "You", 0, false, true), kill("You", "MRYELLOW", 3, true)];
await shot("dist/preview-feed.png", 1500, 520, [[null, []], [["72 FPS", "5:31 PM"], ["Nametags", "Join Alerts", "Kill Feed"]], [["72 FPS", "43 ms", "5:31 PM", "80%", "9/10", "JT98", "3.2 m/s"], []]].map(([stats, mods], i) => ({ x: 250 + i * 500, y: 260, k: 0.52, meshes: [new Hud().draw({ stats, mods, timer: null, route: null, jump: null, song: null, feed }, palette("LibPaste", 1), 1000)] })), 2);

// Every skin on both layouts.
const looks = SKINS.flatMap((k, skin) => [[false, ["to:Visuals"]], [true, ["to:Visuals"]]].map(([wide, ids]) => { const ui = mk({ skin, dock: wide, fxButterflies: true, fxPet: true, favorites: ["fx.butterflies"], dockColor: 1 }); ui.wide = wide; ui.build(); go(ui, ...ids); if (wide) ui.hover(100, 50); ui.toast = null; if (!wide) ui.paintRings(0); ui.buildLive(); return [ui.fill, ui.rings, ui.live]; }));
await shot("dist/preview-skins.png", 3 * 1540, 3 * 740, looks.map((meshes, i) => { const k = i >> 1, x = (k % 3) * 1540, y = (k / 3 | 0) * 740 + 370; return { x: x + (i % 2 ? 970 : 205), y, k: 1, meshes }; }), 1);

// The new pages.
const fresh = [["Practice", { soundRing: true, noLeaves: true }], ["Performance", { fpsGraph: true, rate: 4 }], ["Music", { music: true }], ["Profiles", {}], ["Skins", {}], ["Friends", { friends: ["IDASH\tASH", "x\tMONKE"], notes: ["IDASH\tASH\tGood at 1v1"] }], ["Session", {}], ["Soundboard", {}], ["Knives", { knife: true }, "next", "next"], ["Checker", { gun: true }, "item:gun.all"]];
await shot("dist/preview-new.png", 2 * 1540, 5 * 740, fresh.flatMap(([page, saved, ...more], k) => [false, true].map(wide => { const ui = mk({ ...saved, dock: wide }); ui.wide = wide; ui.build(); go(ui, `to:${page}`, ...more); if (wide) ui.hover(100, 50); ui.toast = null; if (!wide) ui.paintRings(0); ui.buildLive(); return { x: (k % 2) * 1540 + (wide ? 970 : 205), y: (k / 2 | 0) * 740 + 370, k: 1, meshes: [ui.fill, ui.rings, ui.live] }; })), 1);

// The wheel and the ring with the graphs.
const wheels = [[0, -1, 5], [0, 1, 6], [5, 2, 8], [3, 0, 3], [0, -1, 0]].map(([skin, pick, n], i) => { const names = ["Nametags", "Butterflies", "Sound Ring", "Speed Graph", "Night Time", "Laser Checker Gun", "FPS Graph", "Dragon"]; return { x: 400 + (i % 3) * 760, y: 300 + (i / 3 | 0) * 560, k: 1, meshes: [drawWheel(new Mesh2D(), names.slice(0, n).map((label, k) => ({ id: label, label, on: () => k % 2 === 0 })), pick, parse(JSON.stringify({ skin })))] }; });
const wave = (base, size) => Array.from({ length: 60 }, (_, i) => Math.max(0, base + Math.sin(i / 5) * size - (i > 40 && i < 46 ? size * 2 : 0)));
await shot("dist/preview-over.png", 2280, 1160, [...wheels, { x: 1800, y: 860, k: 1, meshes: [drawOverlay(new Mesh2D(), { ring: [0.2, 0, 0.9, 0.4, 0, 0, 0, 0], near: 4.2, flash: 0, speed: wave(5, 2), fps: { values: wave(70, 6), goal: 72 } }, palette("LibPaste", 1))] }], 1);
await browser.close();
