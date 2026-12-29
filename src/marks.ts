/** ok is a normal mod. menu only comes from a cheat menu. maybe can be used to cheat but does not have to be. */
export type Kind = "ok" | "maybe" | "menu" | "unknown";
export interface Mark { name: string; kind: Kind }
/** What a player's game told the room about itself. */
export interface Signs { keys: string[]; codes: number[]; /** The name exactly the way it was sent. */ name?: string }

/** The game itself sets these. */
const GAME = new Set(["didtutorial", "mothershipid", "platform", "gtfcexpirationtime", "isredteam"]);
/** So many known mods at once is a menu that sets every name it knows to hide the real one. Some people really have a lot of normal mods. */
const TOO_MANY = 8, WAY_TOO_MANY = 16;
/** The keyboard of the game only has letters and numbers and stops after 12. */
const TYPED = /^[a-z0-9]{0,12}$/i;
export const isTyped = (name: string) => TYPED.test(name);
/** Network messages that only menus with the shared admin console send. Normal players never send one of these. */
export const MENU_CODES: Record<number, string> = { 53: "ii / Seralyth type", 63: "Seralyth", 68: "ii / Seralyth type", 69: "ii / Seralyth type" };

// Most names come from the mod catalog of Twisty by hoovi1234 (MIT License) and from GoldensGorillaNametags by GoldenIsAProtogen (Non-Commercial License).
const table = (text: string) => text.trim().split("\n").flatMap(line => { const [name, keys] = line.trim().split(" = "); return keys.split(" | ").map(k => [k.toLowerCase(), name] as const); });
const MENUS = new Map(table(`
  Genesis = genesis
  Void = void | void_menu_open
  CCM V2 = 6p72ly3j85pau2g9mda6ib8px | 6xpyykmrcthkhfeufkygxv7xnxpoe2
  Cronos = cronos
  Orbit = orbit | øʀɓɩƭ
  Violet = violet on top | violetpaiduser | violetfreeuser | violetfree
  Obsidian = obsidianmc
  ShibaGT Dark = dark
  Hidden = hidden menu
  Oblivion = oblivion | oblivionuser
  Eye Rock = eyerock reborn
  Asteroid Lite = asteroidlite
  Malachi = y u lookin in here weirdo
  Resurgence = hgrehngio889584739_hugb
  ii Reborn = iiadmincosmetic
  Slient = slientcc
  Renwo = renwo
  Fys Menu = fysmenu
  Eve Watch = evewatch
  Bleh = blehuser
  Tranzic = modmenu
  Control = controlfree
  Mist = mistuser
  Elysor = elysorpaid
  Evicted = evicteduser
  Ghost Elite = ghosteliteuser
  Vanta = vantamenu
  Prime = nexussize
  Xyfer = xyferuser
  LOL Menu = lolmenu
  Lozaros = lozarosmod
  Skidded Menu = skidded menu
  Envision = envision build transform flourish
  Chqser = https://chqser.lol/
  R3 = r3_menu
  Chud = chud menu`));
const MAYBE = new Map(table(`
  Grate = grateversion
  Bark = barkversion
  Monke Havoc = monkehavocversion
  Gorilla Drift = using gorilladrift
  Vivid = vivid
  Elux = elux
  Untitled = untitled
  Atlas = atlas
  Silliness = silliness
  Emote Wheel = emotewheel
  Coke Cosmetics = cokecosmetics
  Legs Not Arms = legsnotarms
  Leg Mod = haslegmod
  Vortex Emotes = stick
  Walk Simulator = walksimulator
  Blueyyy WASD = blueyyy
  Rec Room Cheat = i like cheese
  Quest Metadata Mod = eeeeeeee | lunar and oatmeal are sigma
  Phantom = phantom
  Control = control
  Flux = flux
  Serum = serum
  Elixir = elixir
  Sentinel = sentinel
  Euphoric = euphoric
  GPhys = gphysversion
  Mod Spoofer = spoofer by pulse
  Property Setter = custom property setter`));
const FINE = new Map(table(`
  Gorilla Shirts = gorillashirts | shirtversion | shirtproperties | gs
  Custom Cosmetics = rgba | colour | custommaterial | gorillacosmetics::material | monkecosmetics::material
  Custom Skin = csversion | customskin
  Player Models = pmversion
  Gorilla Faces = gfaces
  Gorilla Pronouns = gpronouns
  Holdable Pad = hp_left
  Banana OS = bananaos
  Banana Phone = bananaphone
  Monke Phone = monkephone | mp25
  Monke Smartphone = msp
  Gorilla Watch = gorillawatch
  Info Watch = infowatch | infowatchversion
  Gorilla Craft = gc
  Gorilla Vehicles = carname
  Gorilla Stats = gorillastats
  Gorilla Trials = gtrials
  Gorilla Cinema = gorillacinema
  Gorilla Shop = gorillashop
  Gorilla Among Us = imposter
  Media Pad = mediapad
  Index = ccolor
  Tic Tac Toe = tictactoe
  Spec Tape = spectapeversion
  Cats = cats | cats updated
  Dogs = made by biotest05 :3 | dogs | dogs mod menu (this shit is legal, mkay?)
  Fys Magic = fys cool magic mod
  Goofy Walk = goofywalkversion
  Chained Together = chainedtogether | chainedtogetheractive
  Body Tracking = body tracking | body estimation | gorilla track | gorilla track 2.3.1 | gorilla track packed | gorillatorsoestimator
  Mod Checker = cheese is gouda | boydoiloveinformation public | boy do i love information | dtaoi | dtasloi | ping | whoisthatmonke version
  Name Tags = fps-nametags for zlothy | gorillanametags | nametagsplusplus | deetags | bingusnametags++
  Simple Boards = github.com/maroon-shadow/simpleboards | simpleboardsversion
  Media Display = github.com/zlothy29iq/gorillamediadisplay | currentsong
  Too Much Info = github.com/zlothy29iq/toomuchinfo
  Room Utils = github.com/zlothy29iq/roomutils-iw
  Monke Click = github.com/zlothy29iq/monkeclick | github.com/zlothy29iq/monkeclick-ci
  Monke Realism = github.com/zlothy29iq/monkerealism
  Rec Room Rig = github.com/zlothy29iq/zloth-recroomrig | aweawe
  Fusioned = fusioned
  Report Menu = kingbingus.oculusreportmenu | isusingmeta
  Camera Mod = odcam | ic | freakcam | hansolo1000falcon, stop reading my custom props
  Spanky UI = spankyui
  Gorilla Pad = gp
  Chat Box = gorillachatbox
  Maxwell = dingus
  Disconnect Mod = disconnect mod
  Player IDs = gorillaplayeriddisplay
  PC Neck Movement = pcneckmovement
  Competitive Plus = competitiveplusplus
  Craft Builder = https://github.com/arielthemonke/gorillacraftautobuilder
  Shiny Utils = shinygorilla
  Eye Tracking = fys epic face tracking shit mod
  Pineapple Terminal = pineappleterminal
  Shut Up Monkes = cody likes burritos
  Fall Monke = fallmonke_prop
  Head Mods = drowsiiiheadmodfications
  Info Board = drowsiiigorillainfoboard
  Profile Pictures = profilepictures`));
/** These write more than one version of their name or say themselves what they are. The ones without a name keep their own. */
const LOOKS: [RegExp, string, Kind][] = [
  [/^libpaste/, "LibPaste V2", "ok"], [/^gorillashirts/, "Gorilla Shirts", "ok"], [/seralyth/, "Seralyth", "menu"], [/stupid ?menu/, "ii Stupid Menu", "menu"], [/hamburbur/, "Hamburbur", "menu"], [/colossal ?cheat/, "CCM", "menu"],
  [/^ur actually so weird for making a mod checker/, "Malachi", "menu"], [/symex/, "Symex", "maybe"], [/colossal/, "Colossal", "maybe"], [/sodium/, "Sodium", "maybe"], [/emote|dance/, "", "maybe"], [/menu|cheat|hack|exploit|noclip/, "", "maybe"],
];
/** This Quest menu gives its user a fake admin rank with all of these. */
const RANK = ["level", "permissions", "privilege", "rank", "role"];

function lookUp(key: string): Mark {
  const menu = MENUS.get(key), maybe = MAYBE.get(key), fine = FINE.get(key);
  if (menu) return { name: menu, kind: "menu" };
  if (maybe) return { name: maybe, kind: "maybe" };
  if (fine) return { name: fine, kind: "ok" };
  const own = key.replace(/[^\x20-\x7e]/g, "?").slice(0, 16);
  for (const [look, name, kind] of LOOKS) if (look.test(key)) return { name: name || own, kind };
  return { name: own, kind: "unknown" };
}

const ORDER: Kind[] = ["menu", "maybe", "ok", "unknown"];
/** Every mod that left a mark with the worst ones first. faked means that the marks were put there to confuse checkers. */
export function judge(signs: Signs): { marks: Mark[]; faked: boolean } {
  const keys = [...new Set(signs.keys.map(k => k.trim().toLowerCase()))].filter(k => k && !GAME.has(k)), found = new Map<string, Mark>();
  const ranked = RANK.every(k => keys.includes(k));
  for (const key of keys) {
    if (ranked && RANK.includes(key)) continue;
    const mark = lookUp(key);
    found.set(mark.name, mark);
  }
  if (ranked) found.set("ME Universal", { name: "ME Universal", kind: "menu" });
  const known = [...found.values()].filter(m => m.kind !== "unknown"), faked = known.length >= WAY_TOO_MANY || (known.length >= TOO_MANY && known.filter(m => m.kind === "menu").length > 1);
  // A message was really sent by that player's game so it still counts when the names are fake.
  const sent = [...new Set(signs.codes.map(c => MENU_CODES[c]).filter(Boolean))].map((name): Mark => ({ name, kind: "menu" }));
  const marks = [...sent, ...(faked ? [] : [...found.values()].filter(m => !sent.some(s => s.name === m.name)))];
  if (signs.name && !isTyped(signs.name)) marks.push({ name: "Impossible Name", kind: "maybe" });
  return { marks: marks.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)), faked };
}
