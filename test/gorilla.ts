// A pretend Gorilla Tag with the same names as the real one.
import { euler } from "../src/fingers.ts";
import { add as add3, conj, length, qmul, rotate, sub, times, toward, type Quat, type V3 } from "../src/math.ts";
import { BONES } from "./bones.ts";
import { classes, hang, Klass, loose, place, stat } from "./fake.ts";

export function createGame() {
  classes.clear();
  const add = (name: string, spec: ConstructorParameters<typeof Klass>[1]) => { const k = new Klass(name, spec); classes.set(name, k); return k; };
  const seen = { taps: [] as any[], buzz: [] as any[], urls: [] as string[], left: 0, joined: [] as string[], sent: [] as any[], presses: [] as any[], tags: [] as any[], frame: 0, net: [] as any[] };

  const VRMap = new Klass("VRMap", { fields: ["rigTarget"] });
  // The bones point along y like the ones of the real gorilla and close around x.
  const bend = ["fingerBone1", "fingerBone2", "fingerBone3", "startingAngle1", "startingAngle2", "startingAngle3", "closedAngle1", "closedAngle2", "closedAngle3", "calcT"], Fingers = Object.fromEntries(["Index", "Middle", "Thumb"].map(n => [n, add(`VRMap${n}`, { fields: n === "Thumb" ? bend.filter(f => !f.endsWith("3")) : bend })])), Follow = add("TransformFollow", { fields: ["transformToFollow", "offset"] });
  /** Everything of one hand and what the game does with it in every frame. */
  const paws: { map: any; own: boolean; now: number[] }[] = [];
  const paw = (rig: any, side: "left" | "right") => {
    // The right hand is the left one in a mirror.
    const m = side === "left" ? 1 : -1, turned = (x: number, y: number, z: number): V3 => [x, y * m, z * m], wrist = hang(rig[`${side}Hand`].rigTarget, [0, 0, 0], euler(turned(90, 0, 90)));
    const palm = [hang(wrist, [0.018 * m, 0.012, 0], euler(turned(0, 0, -9))), hang(wrist, [-0.018 * m, 0.012, 0], euler(turned(0, 0, 7)))];
    for (const [name, up, at, turn, long] of [["Index", palm[0], [0.004 * m, 0.06, 0], turned(4, 0, 9), [0.036, 0.03, 0.026]], ["Middle", palm[1], [-0.004 * m, 0.06, 0], turned(4, 0, -7), [0.036, 0.03, 0.026]], ["Thumb", palm[0], [0.02 * m, 0.012, 0.008], turned(10, 0, -40), [0.036, 0.03]]] as [string, any, V3, V3, number[]][]) {
      const map: Record<string, any> = { calcT: 0 }; let bone = up;
      long.forEach((n, i) => { const start: V3 = i ? [6, 0, 0] : turn, end: V3 = [name === "Thumb" ? 45 : [72, 88, 60][i], 0, i ? 0 : turn[2]]; bone = map[`fingerBone${i + 1}`] = hang(bone, i ? [0, long[i - 1], 0] : at, euler(start)); map[`startingAngle${i + 1}`] = start; map[`closedAngle${i + 1}`] = end; if (i === long.length - 1) hang(bone, [0, n, 0]); });
      rig[side + name] = Fingers[name].make(map); paws.push({ map: rig[side + name], own: rig.isOfflineVRRig, now: long.map(() => -1) });
    }
  };
  /** Gives a gorilla its real hands. The buttons of the game follow your own index fingers. */
  const grow = (rig: any) => { for (const side of ["left", "right"] as const) { paw(rig, side); if (rig === me) { tip[side].parts = [Follow.make({ transformToFollow: hang(rig[`${side}Index`].fingerBone3, [0, 0.024, 0]), offset: [0, 0.004, 0.002] })]; } } };
  const IK = add("GorillaIK", { fields: ["leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand", "initialUpperLeft", "initialLowerLeft", "initialUpperRight", "initialLowerRight",
    "headBone", "bodyBone", "targetLeft", "targetRight", "targetHead", "targetBodyRot", "lerpBodyRot", "leftElbowDirection", "lerpLeftElbowDirection", "rightElbowDirection", "lerpRightElbowDirection", "usingUpdatedIK", "renderDisplacement", "hasLeftOverride", "hasRightOverride", "leftOverrideWorldPos", "rightOverrideWorldPos"],
    methods: { SkeletonUpdate: (_i) => {} } });
  const ikSteps: ((m: any) => void)[] = [], skeletonSteps: ((i: any) => void)[] = [];
  /** Gives it a whole body with bones like the real one and three things to see and one that only its own eyes see. */
  const embody = (rig: any, table: typeof BONES = BONES, tells = false, low: V3 = [0, -0.3474, 0]) => {
    const made = new Map<string, any>(), rest = new Map<string, { pos: V3; rot: Quat }>(), kids: any[] = [];
    for (const [name, up, at, raw] of table) { const turned = raw.map(v => v / Math.hypot(...raw)) as Quat; made.set(name, hang(up ? made.get(up) : rig.transform, up ? at : low, turned)); const u = rest.get(up); rest.set(name, u ? { pos: add3(u.pos, rotate(u.rot, at)), rot: qmul(u.rot, turned) } : { pos: [0, 0, 0], rot: turned }); }
    rig.head = VRMap.make({ rigTarget: made.get("head") });
    if (tells) { const b = (n: string) => made.get(n), q = (n: string) => made.get(n).turned; rig.ik = IK.make({ leftUpperArm: b("upper_arm_L"), leftLowerArm: b("forearm_L"), leftHand: b("hand_L"), rightUpperArm: b("upper_arm_R"), rightLowerArm: b("forearm_R"), rightHand: b("hand_R"), initialUpperLeft: q("upper_arm_L"), initialLowerLeft: q("forearm_L"), initialUpperRight: q("upper_arm_R"), initialLowerRight: q("forearm_R"),
      headBone: b("head"), bodyBone: b("body.002"), targetLeft: b("hand_L"), targetRight: b("hand_R"), targetHead: b("head"), targetBodyRot: [...q("body.002")], lerpBodyRot: [...q("body.002")], leftElbowDirection: [0, 0, 0], lerpLeftElbowDirection: [0, 0, 0], rightElbowDirection: [0, 0, 0], lerpRightElbowDirection: [0, 0, 0], usingUpdatedIK: false, renderDisplacement: [0, 0, 0], hasLeftOverride: false, hasRightOverride: false, leftOverrideWorldPos: [0, 0, 0], rightOverrideWorldPos: [0, 0, 0] }); }
    const angles = (q: Quat): V3 => { const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map(v => rotate(q, v)), d = 180 / Math.PI; return [Math.asin(Math.max(-1, Math.min(1, -z[1]))) * d, Math.atan2(z[0], z[2]) * d, Math.atan2(x[1], y[1]) * d]; };
    for (const [side, S] of [["left", "L"], ["right", "R"]] as const) {
      const p = (n: string) => rest.get(`${n}_${S}`)!, out = sub(times(add3(p("f_index_01").pos, p("f_middle_01").pos), 0.5), p("hand").pos), raw = sub(p("f_index_01").pos, p("f_middle_01").pos), k = (raw[0] * out[0] + raw[1] * out[1] + raw[2] * out[2]) / length(out) ** 2, flat = sub(raw, times(out, k)), axis = times(flat, 1 / length(flat));
      rig[`${side}Hand`].rigTarget = made.get(`hand_${S}`);
      for (const [n, bones, by] of [["Index", "f_index_0", [70, 85, 62]], ["Middle", "f_middle_0", [70, 88, 62]], ["Thumb", "thumb_0", [20, 32]]] as [string, string, number[]][]) {
        const map: Record<string, any> = { calcT: 0 }; by.forEach((a, i) => { const id = `${bones}${i + 1}`, own = table.find(b => b[0] === `${id}_${S}`)![3], h = ((S === "R" ? 1 : -1) * a * Math.PI) / 360, local = rotate(conj(p(id).rot), axis); map[`fingerBone${i + 1}`] = made.get(`${id}_${S}`); map[`startingAngle${i + 1}`] = angles(own); map[`closedAngle${i + 1}`] = angles(qmul(own, [local[0] * Math.sin(h), local[1] * Math.sin(h), local[2] * Math.sin(h), Math.cos(h)])); });
        rig[side + n] = Fingers[n].make(map); paws.push({ map: rig[side + n], own: rig.isOfflineVRRig, now: by.map(() => -1) });
      }
    }
    const put = (name: string, on: any, skin: boolean, layer = 0, enabled = true) => { const r = (skin ? Skin : MeshR).make({ name, enabled, off: false, sharedMaterial: Mat.make({ name: `${name} coat` }), mesh: { name }, transform: on, bones: skin ? [...made.values()] : null, root: made.get("body.002") }), go = Node.make({ name, things: [r], kids: [], layer }); r.node = go; if (!skin) go.things.push(Filter.make({ mesh: { name }, node: go })); kids.push(go); return r; };
    rig.parts = [put("fur", hang(rig.transform, [0, 0, 0]), true), put("face", hang(made.get("head"), [0, 0, 0.02]), false), put("hat", hang(made.get("head"), [0, 0.2, 0]), false), put("glasses for you", hang(made.get("head"), [0, 0.1, 0.1]), false, 9), put("hidden", hang(made.get("head"), [0, 0, 0]), false, 0, false)];
    rig.node = Node.make({ name: "gorilla", things: [], kids }); rig.skeleton = made;
  };
  /** The game bends its own fingers a bit more in every frame and the ones of others only when they really change. */
  const flex = () => { for (const p of paws) p.now.forEach((n, i) => { const to = toward(euler(p.map[`startingAngle${i + 1}`]), euler(p.map[`closedAngle${i + 1}`]), p.map.calcT), bone = p.map[`fingerBone${i + 1}`], step = Math.floor(p.map.calcT * 10.1); if (p.own) bone.turned = toward(bone.turned, to, 0.15) as Quat; else if (n !== step) { p.now[i] = step; bone.turned = to; } }); for (const side of ["left", "right"] as const) { const f = tip[side].parts?.[0]; if (f) tip[side].pos = add3(f.transformToFollow.pos, rotate(f.transformToFollow.rot, f.offset)); } };
  const Stats = new Klass("PlayerStats", { fields: ["FPS", "Ping"] });
  const Voice = new Klass("PhotonVoiceView", { fields: ["IsSpeaking", "SpeakerInUse"] });
  const Hash = add("ExitGames.Client.Photon.Hashtable", { alloc: () => new Table(), methods: { ".ctor": _h => {}, set_Item: (h, key, value) => { h.set(key, value); }, Remove: (h, key) => { h.delete(key); } } });
  class Table extends Map<any, any> { klass = Hash; }
  /** What this player told everyone and answers of the room that are still on the way. */
  const told: [string, string | null][] = [], answers: (() => void)[] = [];
  const Photon = add("Photon.Realtime.Player", { fields: ["CustomProperties"], kinds: { SetCustomProperties: ["ref", "ref", "ref"] }, methods: { SetCustomProperties: (p, change, _expected, _flags) => {
    for (const [k, v] of change) { told.push([k, v]); answers.push(() => { if (v === null) p.CustomProperties.delete(k); else p.CustomProperties.set(k, v); }); }
    return true;
  } } });
  const Audio = add("UnityEngine.AudioSource", { fields: ["mute"] }), Speaker = new Klass("Speaker", { fields: ["source"], kinds: { GetComponent: ["System.Type"] }, methods: { GetComponent: (s, _type) => s.source } });
  const Net = add("NetPlayer", { fields: ["NickName", "ActorNumber", "IsLocal", "IsMasterClient", "UserId", "PlayerRef"] });
  const Box = add("RigContainer", { fields: ["m_playerStats", "Voice", "hasManualMute", "quiet"], enums: { "SetMuted/0": { Auto: 1, Manual: 2 }, "IsMutedFor/0": { Auto: 1, Manual: 2 } },
    methods: { SetMuted: (b, why, v) => { if (why !== 2) throw new Error("wrong reason"); b.quiet = v; }, IsMutedFor: (b, why) => why === 2 && b.quiet } });
  const Rig = add("VRRig", { fields: ["Creator", "playerNameVisible", "playerColor", "fps", "rigContainer", "head", "leftHand", "rightHand", "scaleFactor", "isOfflineVRRig", "InitializedCosmetics", "_playerOwnedCosmetics", "currentRankedSubTierPC", "currentRankedSubTierQuest", "SpeakingLoudness", "replacementVoiceLoudnessThreshold",
    "syncPos", "grabbedRopeIndex", "mountedMovingSurfaceId", "hoverboardVisual", "leftHandLink", "rightHandLink", "zoneEntity", "cosmeticSet", "taggedById", "inTryOnRoom", ...["left", "right"].flatMap(s => ["Index", "Middle", "Thumb"].map(n => s + n))], kinds: { GetComponent: ["System.Type"], GetComponentInChildren: ["System.Type"], IsItemAllowed: ["System.String"] },
    methods: {
      GetComponent: (_r, _t) => null, GetComponentInChildren: (r, _t) => r.ik ?? null, get_gameObject: r => r.node, PlayHandTapLocal: (_r, sound, left, volume) => { seen.taps.push([sound, left, volume]); }, IsItemAllowed: (r, name) => r._playerOwnedCosmetics.has(name),
      PostTick: (_r) => {},
      OnSerializeWrite: (r, _stream, _info) => {
        const loc = (t: any) => ({ pos: [...(t.at ?? t.pos ?? [0, 0, 0])], rot: [...(t.turned ?? t.rot ?? [0, 0, 0, 1])] });
        seen.net.push({ pos: [...r.transform.pos], rot: [...r.transform.rot], head: r.head?.rigTarget ? loc(r.head.rigTarget) : null, left: r.leftHand?.rigTarget ? loc(r.leftHand.rigTarget) : null, right: r.rightHand?.rigTarget ? loc(r.rightHand.rigTarget) : null, fingers: ["rightIndex", "rightMiddle", "rightThumb", "leftIndex", "leftMiddle", "leftThumb"].map(n => r[n]?.calcT) });
      },
    } });
  const Zone = add("ZoneEntity", { fields: ["currentZone"], enums: { currentZone: { forest: 0, city: 1, canyon: 3, beach: 4, skyJungle: 6, none: 11 } } }), Wear = new Klass("CosmeticSet", { fields: ["items"] });
  const Board = new Klass("HoverboardVisual", { fields: ["IsHeld"] }), Link = new Klass("HandLink", { fields: ["on"], methods: { IsLinkActive: l => l.on } });

  let actors = 0;
  const player = (name: string, color: number[], at: V3, extra: Record<string, any> = {}) => {
    const { fps = 72, ping = 40, host = false, items = [], local = false, ready = true, mods = [], ...rest } = extra, tf = place(at);
    return Rig.make({ Creator: Net.make({ NickName: name.toLowerCase(), ActorNumber: ++actors, IsLocal: local, IsMasterClient: host, UserId: `U${actors}`, PlayerRef: Photon.make({ CustomProperties: new Table([["didTutorial", true], [255, 1], ...mods.map((k: string) => k.split("=").length > 1 ? k.split("=") as [string, string] : [k, "1"] as const)] as [any, any][]) }) }), playerNameVisible: name, playerColor: [...color.map(c => c / 9), 1], fps: 0,
      rigContainer: Box.make({ m_playerStats: Stats.make({ FPS: fps, Ping: ping }), Voice: Voice.make({ IsSpeaking: false, SpeakerInUse: Speaker.make({ source: Audio.make({ mute: false }) }) }), hasManualMute: false, quiet: false }), head: VRMap.make({ rigTarget: tf }), leftHand: VRMap.make({ rigTarget: place([at[0] - 0.3, at[1], at[2]]) }), rightHand: VRMap.make({ rigTarget: place([at[0] + 0.3, at[1], at[2]]) }), transform: tf, scaleFactor: 1, isOfflineVRRig: local, syncPos: null, grabbedRopeIndex: -1, mountedMovingSurfaceId: -1, hoverboardVisual: Board.make({ IsHeld: false }), leftHandLink: Link.make({ on: false }), rightHandLink: null, zoneEntity: Zone.make({ currentZone: 0 }), cosmeticSet: Wear.make({ items: [{ itemName: "null" }, ...items.map((itemName: string) => ({ itemName }))] }), taggedById: -1, inTryOnRoom: false,
      InitializedCosmetics: ready, _playerOwnedCosmetics: new Set(items), currentRankedSubTierPC: 0, currentRankedSubTierQuest: 0, SpeakingLoudness: 0, replacementVoiceLoudnessThreshold: 0.05, ...rest });
  };

  const me = player("PIXELPASTE", [9, 4, 7], [0, 1, 0], { local: true });
  const rigs = [me, player("SANDELS", [6, 6, 9], [0, 1, 3], { fps: 90, host: true }), player("ASH", [9, 0, 3], [2, 1, 4], { fps: 144 }), player("TUMEUT", [9, 7, 4], [0, 1, 30], { items: ["LBAAA.", "S. FIRST LOGIN"] })];
  /** Waits in the pool and belongs to nobody. */
  const free = Rig.make({ Creator: null, playerNameVisible: "", playerColor: [0, 0, 0, 1], isOfflineVRRig: false });
  add("VRRigCache", { statics: { ActiveRigs: [...rigs, free] } });

  const hand = { left: place([-0.2, 1, 0.4]), right: place([0.3, 1, 0.4]) }, tip = { left: place([-0.2, 0.95, 0.42]), right: place([0.3, 0.95, 0.42]) }, eyes = place([0, 1.2, 0]);
  const Thing = new Klass("GameObject"), Tagger = add("GorillaTagger", { fields: ["leftHandTransform", "rightHandTransform", "leftHandTriggerCollider", "rightHandTriggerCollider", "mainCamera", "headCollider", "offlineVRRig"],
    methods: { StartVibration: (_t, left, power, time) => { seen.buzz.push([left, power, time]); }, LateUpdate: _t => {} } });
  const tagger = Tagger.make({ leftHandTransform: hand.left, rightHandTransform: hand.right, leftHandTriggerCollider: Thing.make({ transform: tip.left }), rightHandTriggerCollider: Thing.make({ transform: tip.right }), mainCamera: Thing.make({ transform: eyes }), headCollider: Thing.make({ transform: eyes }), offlineVRRig: me });
  Tagger.statics.Instance = tagger;
  const touch = { left: false, right: false };
  const Body = add("GorillaLocomotion.GTPlayer", { fields: ["scale", "locomotionEnabledLayers"], methods: { GetControllerTransform: (_b, left) => (left ? hand.left : hand.right), IsHandTouching: (_b, left) => (left ? touch.left : touch.right), LateUpdate: _b => {} } });
  Body.statics.Instance = Body.make({ scale: 1, locomotionEnabledLayers: { m_Mask: 513 } });
  const Poller = add("ControllerInputPoller", { fields: ["leftControllerSecondaryButton", "rightControllerSecondaryButton", "leftControllerPrimaryButton", "rightControllerPrimaryButton", "leftControllerGripFloat", "rightControllerGripFloat", "leftControllerIndexFloat", "rightControllerIndexFloat", "leftControllerPrimary2DAxis", "rightControllerPrimary2DAxis"] }), poller = Poller.make({ leftControllerPrimary2DAxis: [0, 0], rightControllerPrimary2DAxis: [0, 0], leftControllerPrimaryButton: false, rightControllerPrimaryButton: false, leftControllerGripFloat: 0, rightControllerGripFloat: 0, leftControllerIndexFloat: 0, rightControllerIndexFloat: 0, leftControllerSecondaryButton: false, rightControllerSecondaryButton: false });
  Poller.statics.instance = poller;

  const NetBase = add("NetworkSystem", { fields: ["LocalRecorder", "InRoom", "RoomName", "RoomPlayerCount", "SessionIsPrivate", "GameModeString", "CurrentRegion", "LocalPlayer", "tags"] });
  const NetPun = new Klass("NetworkSystemPUN", { parent: NetBase, methods: { ReturnToSinglePlayer: n => { seen.left++; n.InRoom = false; }, GetPlayerPlatform: (n, p) => n.tags[p.UserId] ?? "" } });
  const net = NetPun.make({ InRoom: true, RoomName: "JT98", RoomPlayerCount: 4, SessionIsPrivate: true, GameModeString: "forest;DEFAULT;INFECTION;;", CurrentRegion: "us/*", LocalPlayer: me.Creator, tags: { [rigs[1].Creator.UserId]: "Steam" } });
  NetBase.statics.Instance = net;
  const PhotonRoom = new Klass("Room", { fields: ["Name", "PlayerCount", "MaxPlayers", "IsVisible"] });
  const photon = add("Photon.Pun.PhotonNetwork", { statics: { LocalPlayer: me.Creator.PlayerRef, CurrentRoom: PhotonRoom.make({ Name: "JT98", PlayerCount: 4, MaxPlayers: 10, IsVisible: false }) }, methods: { GetPing: stat(() => 43), Disconnect: stat(() => { seen.left++; }) } });

  const Manager = add("GorillaGameManager", {}), TagManager = add("GorillaTagManager", { parent: Manager, fields: ["currentInfected", "currentIt", "isCurrentlyTag", "slowJumpLimit", "fastJumpLimit"], methods: {
    LocalCanTag: (m, my, other) => {
      if (m.isCurrentlyTag) { if (my === m.currentIt) return my !== other; return false; }
      if (m.currentInfected.includes(my)) return !m.currentInfected.includes(other);
      return false;
    },
    LocalTag: (_m, tagged, tagging, _body, _left) => { seen.tags.push([tagged, tagging]); },
  } });
  const mode = TagManager.make({ currentInfected: [], currentIt: null, isCurrentlyTag: false, slowJumpLimit: 6.5, fastJumpLimit: 8.5 }), grey = add("GreyZoneManager", { fields: ["GreyZoneActive"] }).make({ GreyZoneActive: false }); classes.get("GreyZoneManager")!.statics.Instance = grey;
  Manager.statics.instance = mode;
  const fog = { on: true, ground: [0.5, 0.6, 0.7, 0.8] };
  add("UnityEngine.RenderSettings", { methods: { get_fog: stat(() => fog.on), set_fog: stat((v: boolean) => { fog.on = v; }) } });
  const ShaderK = add("UnityEngine.Shader", { fields: ["name"], methods: { Find: stat((n: string) => ["Sprites/Default", "Unlit/Transparent", "Legacy Shaders/Transparent/Diffuse", "UI/Default"].includes(n) ? ShaderK.make({ name: n }) : null), GetGlobalColor: stat((n: string) => [...(n.includes("GameLight") ? shared.ambient : fog.ground)]), SetGlobalColor: stat((_n: string, c: number[]) => { fog.ground = c; }) } });
  const shared = { ambient: [0.1, 0.1, 0.1, 1] };
  const lamps = add("GameLightingManager", { fields: ["customVertexLightingEnabled"], methods: { SetCustomDynamicLightingEnabled: (m, on) => { m.customVertexLightingEnabled = on; }, SetAmbientLightDynamic: (_m, c) => { shared.ambient = c; } } }); lamps.statics.instance = lamps.make({ customVertexLightingEnabled: false });
  const Words = add("TMPro.TMP_Text", { fields: ["name", "text"] }), texts = [["motdHeadingText", "MOTD"], ["motdBodyText", "NEWS"], ["COCBodyText_TitleData", "BE NICE"], ["ScoreText", "5"]].map(([name, text]) => Words.make({ name, text }));
  const sounds: any[] = [], Clip = add("UnityEngine.AudioClip", { kinds: { Create: ["System.String", "i32", "i32", "i32", "bool"] }, methods: { Create: stat((_n: string, n: number, _c: number, rate: number, _s: boolean) => Clip.make({ n, rate })), SetData: (c, d, _at) => { if (d.length !== c.n * 4) throw new Error("wrong length"); } } });
  const Source = add("UnityEngine.AudioSource", { methods: { PlayOneShot: (_s, c, _v) => { sounds.push(c); }, set_spatialBlend: (_s, _v) => {}, Stop: _s => {} } });
  const restarts = { n: 0, bad: false }, Recorder = add("Photon.Voice.Unity.Recorder", { fields: ["SourceType", "AudioClip", "LoopAudioClip", "TransmitEnabled", "IsCurrentlyTransmitting"], kinds: { RestartRecording: ["bool"] }, methods: { RestartRecording: (_r, _force) => { if (restarts.bad) throw new Error("no"); restarts.n++; } } });
  classes.set("Photon.Voice.Unity.Recorder/InputSourceType", new Klass("InputSourceType", { enums: { "": { Microphone: 0, AudioClip: 1, Factory: 2 } } }));
  const mic = Recorder.make({ SourceType: 2, AudioClip: "old", LoopAudioClip: true, TransmitEnabled: true, IsCurrentlyTransmitting: false }); net.LocalRecorder = mic;
  /** The maps that are loaded right now. Everything in the scenery belongs to the first one or says where it is. Every map is one tree with a branch in between. */
  const maps = { ids: [1], ready: true, searched: [] as number[] };
  const inside = (type: any, node: any): any[] => [...node.things.filter((x: any) => x.klass === type || x.klass.spec.parent === type), ...node.kids.flatMap((k: any) => inside(type, k))];
  const Node = add("UnityEngine.GameObject", { fields: ["name"], kinds: { GetComponentsInChildren: ["System.Type", "System.Boolean"], GetComponent: ["System.Type"] }, methods: { ".ctor": (g, n) => { g.made = true; g.name = n; g.things = []; g.kids = []; born.push(g); }, AddComponent: (g, t) => { const c = [Skin, MeshR, Filter].includes(t) ? t.make({ node: g, enabled: true }) : Source.make(); g.things?.push(c); return c; }, SetActive: (g, on) => { g.on = on; }, get_layer: g => g.layer ?? 0, get_transform: g => g.transform ??= g.made ? Object.assign(loose(), { node: g }) : Branch.make({ node: g }), GetComponent: (g, type) => g.things.find((x: any) => x.klass === type) ?? null, GetComponentsInChildren: (g, type, _all) => inside(type, g) } });
  /** Everything that got made while the game runs and is not gone yet. */
  const born: any[] = [];
  const Branch: Klass = add("UnityEngine.Transform", { fields: ["childCount", "name"], kinds: { GetComponent: ["System.Type"], SetParent: ["UnityEngine.Transform", "System.Boolean"] }, methods: { SetParent: (t, up, _stay) => { t.up = up; (up.kids ??= []).push(t); }, get_gameObject: t => t.node, GetComponent: (t, type) => t.node.things.find((x: any) => x.klass === type) ?? null, GetChild: (t, i) => { const k = t.node.kids[i]; return k.transform ??= Branch.make({ node: k, name: k.name, childCount: k.kids.length }); }, get_hierarchyCount: _t => 5000 } });
  const node = (name: string, things: any[], kids: any[] = []) => { const g = Node.make({ name, things, kids }); g.transform = Branch.make({ node: g, name, childCount: kids.length }); return g; };
  const tree = (id: number) => { maps.searched.push(id); return [node("empty", []), node(`map ${id}`, [], [node("stuff", [], [...scenery, ...(id === 1 ? texts : [])].filter(x => !x.dead && (x.map ?? 1) === id).map(x => node(x.name, [x]))), node("Player Objects", [], [node("x", [thing("leaves of a player")])])])]; };
  add("UnityEngine.SceneManagement.Scene", { methods: { get_isLoaded: _s => maps.ready, GetRootGameObjects: s => tree(s.readS32()) } });
  add("UnityEngine.Camera", { statics: { main: new Klass("Camera", { fields: ["nearClipPlane", "farClipPlane"] }).make({ nearClipPlane: 0.3, farClipPlane: 500 }) } });
  const Renderer = add("UnityEngine.Renderer", { methods: { get_enabled: r => r.enabled, set_enabled: (r, v) => { r.enabled = v; }, get_bounds: r => ({ readByteArray: () => new Float32Array(r.box ?? [0, 0, 0, 1, 1, 1]).buffer }) } });
  const seenBits = { get_gameObject: (r: any) => r.node, get_transform: (r: any) => r.transform ?? r.node.transform, get_sharedMaterial: (r: any) => r.sharedMaterial, set_sharedMaterial: (r: any, m: any) => { r.sharedMaterial = m; }, get_sharedMaterials: (r: any) => [r.sharedMaterial], set_sharedMaterials: (r: any, m: any) => { r.sharedMaterial = m[0]; }, set_forceRenderingOff: (r: any, v: any) => { r.off = v; }, GetComponent: (r: any, type: any) => r.node.things.find((x: any) => x.klass === type) ?? null };
  const Skin = add("UnityEngine.SkinnedMeshRenderer", { parent: Renderer, fields: ["name", "enabled", "sharedMaterial"], kinds: { GetComponent: ["System.Type"] }, methods: { ...seenBits, get_sharedMesh: r => r.mesh, set_sharedMesh: (r, m) => { r.mesh = m; }, get_bones: r => r.bones, set_bones: (r, b) => { r.bones = b; }, get_rootBone: r => r.root, set_rootBone: (r, b) => { r.root = b; }, set_updateWhenOffscreen: (r, v) => { r.always = v; } } });
  const Filter = add("UnityEngine.MeshFilter", { methods: { get_sharedMesh: f => f.mesh, set_sharedMesh: (f, m) => { f.mesh = m; } } });
  add("UnityEngine.LayerMask", { methods: { NameToLayer: stat((n: string) => (n === "NoMirror" ? 9 : -1)) } });
  const MeshR = add("UnityEngine.MeshRenderer", { parent: Renderer, fields: ["name", "enabled", "sharedMaterial"], kinds: { GetComponent: ["System.Type"] }, methods: seenBits }),
    Mat = add("UnityEngine.Material", { fields: ["name", "color", "mainTexture", "shader"], kinds: { ".ctor": ["ref"] }, methods: { ".ctor": (_m, _s) => {}, SetColor: (m, _n, c) => { m.color = [...c]; }, set_renderQueue: (_m, _q) => {}, set_hideFlags: (_m, _f) => {}, SetTexture: (m, _n, t) => { m.mainTexture = t; }, set_mainTexture: (m, t) => { m.mainTexture = t; } } });
  const thing = (name: string, mat = "atlas", enabled = true) => MeshR.make({ name, enabled, sharedMaterial: Mat.make({ name: mat }) });
  const scenery = [thing("treeTrunk"), thing("smallleaves"), thing("UnityTempFile-12", "leaves_green"), thing("Leaf Hat"), thing("PlayerLeaves"), thing("fallleaves", "x", false), thing("ground")];
  add("UnityEngine.Object", { methods: { DontDestroyOnLoad: stat((_o: any) => {}), Destroy: stat((o: any) => { const i = born.indexOf(o); if (i >= 0) { born.splice(i, 1); o.dead = true; } }), FindObjectsOfType: stat((t: any, _all: boolean) => (t === Words ? texts : scenery)) } });
  add("UnityEngine.SceneManagement.SceneManager", { statics: { get sceneCount() { return maps.ids.length; } }, methods: { GetSceneAt: stat((i: number) => ({ readS32: () => maps.ids[i] })) } });
  const screen = { hz: 72, rates: [60, 72, 80, 90], asked: [] as number[], stubborn: false };
  add("OVRPlugin", { methods: { get_systemDisplayFrequency: stat(() => screen.hz), get_systemDisplayFrequenciesAvailable: stat(() => screen.rates), set_systemDisplayFrequency: stat((v: number) => { screen.asked.push(v); if (!screen.stubborn) screen.hz = v; }) } });
  add("Unity.XR.Oculus.Performance", { methods: { TryGetAvailableDisplayRefreshRates: stat((o: any) => { o.ptr = screen.rates; return true; }), TryGetDisplayRefreshRate: stat((o: any) => { o.far = screen.hz; return true; }), TrySetDisplayRefreshRate: stat((v: number) => { screen.asked.push(v); screen.hz = v; return true; }) } });
  const pipe = new Klass("UniversalRenderPipelineAsset", { fields: ["renderScale"] }).make({ renderScale: 0.95 });
  add("UnityEngine.Rendering.GraphicsSettings", { statics: { currentRenderPipeline: pipe } });
  const eyeScale = { value: 1 };
  add("UnityEngine.XR.XRSettings", { methods: { get_eyeTextureResolutionScale: stat(() => eyeScale.value), set_eyeTextureResolutionScale: stat((v: number) => { eyeScale.value = v; }) } });

  const wire = add("Photon.Realtime.LoadBalancingClient", { methods: { OnEvent: (_c, _e) => {} } });
  photon.statics.NetworkingClient = wire.make();
  add("ExitGames.Client.Photon.EventData", { fields: ["Code", "sender"] });
  const Button = new Klass("GorillaPlayerLineButton", { fields: ["isOn"] });
  const Line = add("GorillaPlayerScoreboardLine", { fields: ["linePlayer", "playerVRRig", "muteButton"], enums: { "PressButton/1": { Mute: 3, Report: 4 } },
    methods: { PressButton: (l, on, kind) => { seen.presses.push([l.playerVRRig.playerNameVisible, on, kind, l.muteButton.isOn]); l.playerVRRig.rigContainer.quiet = on; } } });
  const board = add("GorillaScoreboardTotalUpdater", { statics: { allScoreboardLines: rigs.slice(1).map(r => Line.make({ linePlayer: r.Creator, playerVRRig: r, muteButton: Button.make({ isOn: false }) })) } });

  const Computer = add("GorillaNetworking.GorillaComputer", { fields: ["roomToJoin", "startupMillis"], enums: { "ProcessRoomState/0": { enter: 40, delete: 41 } }, methods: { ProcessRoomState: (c, key) => { if (key === 40) seen.joined.push(c.roomToJoin); } } });
  Computer.statics.instance = Computer.make({ roomToJoin: "", startupMillis: 5 });

  const Day = add("BetterDayNightManager", { fields: ["currentSetting", "lastSentTimeIndex", "overrideWeather", "overrideWeatherType", "computerInit", "lastIndex"], kinds: { SetTimeOfDay: ["i32", "bool"] }, enums: { currentSetting: { Normal: 0, Static: 1 }, "SetFixedWeather/0": { None: 0, Raining: 1 } }, methods: {
    SetTimeOfDay: (d, i, _now) => { if (typeof _now !== "boolean") throw new Error("not a yes or no"); d.currentSetting = 1; d.lastSentTimeIndex = i; }, ClearTimeOfDay: d => { d.currentSetting = 0; }, UpdateTimeOfDay: (_d, _now) => {},
    SetFixedWeather: (d, t) => { d.overrideWeather = true; d.overrideWeatherType = t; }, ClearFixedWeather: d => { d.overrideWeather = false; },
    // This is what other players would get.
    OnPlayerJoined: d => { seen.sent.push([d.currentSetting, d.lastSentTimeIndex, d.overrideWeather, d.overrideWeatherType]); } } });
  const day = Day.make({ currentSetting: 0, lastSentTimeIndex: 3, overrideWeather: false, overrideWeatherType: 0, computerInit: true, lastIndex: 7 });
  Day.statics.instance = day;

  add("UnityEngine.Texture2D", { methods: { SetPixels32: (_t, _c) => {} } });
  add("UnityEngine.SystemInfo", { statics: { batteryLevel: 0.87 } });
  add("UnityEngine.Application", { methods: { OpenURL: stat((u: string) => { seen.urls.push(u); }) } });
  const time = add("UnityEngine.Time", { statics: { frameCount: 0 } });
  const canvas = add("UnityEngine.Canvas", { methods: { SendWillRenderCanvases: stat(() => {}) } });
  /** Flat walls that look along z. Each one is a place on z and the smallest and biggest x. */
  const walls: [number, number, number][] = [], rays = { count: 0, masks: new Set<number>(), kind: new Set<number>() };
  const ray = (from: V3, d: V3, out: any, far: number, mask: number, kind: number) => {
    rays.count++; rays.masks.add(mask); rays.kind.add(kind); let best = far, hit = false;
    for (const [z, a, b] of walls) { const t = (z - from[2]) / d[2], x = from[0] + d[0] * t; if (t > 0 && t < best && x >= a && x <= b) { best = t; hit = true; } }
    if (solid.floor !== null && d[1] < 0 && (solid.floor - from[1]) / d[1] < best) { best = Math.max(0, (solid.floor - from[1]) / d[1]); hit = true; }
    out.far = best; return hit;
  };
  /** Everything solid under the players and special things in one place. */
  const solid = { floor: null as number | null, things: [] as { at: V3; parts: any[] }[] }, Part = new Klass("Collider", { kinds: { GetComponentInParent: ["System.Type"], GetComponent: ["System.Type"] }, methods: { GetComponentInParent: (c, type) => c.parts.find((p: any) => p.klass === type) ?? null, GetComponent: (c, type) => c.parts.find((p: any) => p.klass === type) ?? null } });
  const Water = add("GorillaLocomotion.Swimming.WaterVolume", {}), Climb = add("GorillaLocomotion.Climbing.GorillaClimbable", {}), Floor = add("GorillaSurfaceOverride", { fields: ["extraVelMaxMultiplier"] });
  const touches = (p: V3, r: number) => (solid.floor !== null && p[1] - solid.floor < r) || walls.some(([z, a, b]) => Math.abs(z - p[2]) < r && p[0] > a - r && p[0] < b + r);
  /** Zones count only when someone asks for them and then the ground does not matter. */
  const hits = (p: V3, r: number, mask: number, kind: number) => (kind === 2 && mask === -1 ? solid.things.filter(t => Math.hypot(...t.at.map((v, i) => v - p[i])) < r).map(t => Part.make({ parts: t.parts })) : touches(p, r) ? [Part.make({ parts: [] })] : []);
  const ball = ["UnityEngine.Vector3", "System.Single"], rest = ["System.Int32", "UnityEngine.QueryTriggerInteraction"];
  const physics = add("UnityEngine.Physics", { kinds: { CheckSphere: [...ball, ...rest], OverlapSphere: [...ball, ...rest], OverlapSphereNonAlloc: [...ball, "UnityEngine.Collider[]", ...rest] }, methods: { Raycast: stat((a: V3, b: V3, out: any, far: number, mask: number, kind: number) => ray(a, b, out, far, mask, kind)),
    CheckSphere: stat((p: V3, r: number, mask: number, kind: number) => { rays.masks.add(mask); rays.kind.add(kind); return touches(p, r); }), OverlapSphere: stat((p: V3, r: number, mask: number, kind: number) => hits(p, r, mask, kind)), OverlapSphereNonAlloc: stat((p: V3, r: number, room: any[], mask: number, kind: number) => { const all = hits(p, r, mask, kind).slice(0, room.length); all.forEach((v, i) => { room[i] = v; }); return all.length; }) } });
  add("UnityEngine.Collider", {});
  const IKManager = add("GorillaIKMgr", { methods: { LateUpdate: (m) => { for (const step of ikSteps) step(m); } } }), ikManager = IKManager.make({});
  (IK.methods.SkeletonUpdate as any).body = (ik: any) => { for (const step of skeletonSteps) step(ik); };
  const xr = { left: false, right: false, buttons: new Set<string>() };
  add("UnityEngine.XR.InputDevices", { methods: { GetDeviceAtXRNode: stat((n: number) => ({ readU64: () => n })), TryGetFeatureValue_bool: stat((id: number, u: string, out: any) => { out.writeU8(+(u === "SecondaryButton" ? (id === 4 ? xr.left : xr.right) : xr.buttons.has(`${id}${u}`))); return true; }) } });
  (globalThis as any).Memory = { alloc: () => { let v = 0, id = 0; const box: any = { far: 0, writePointer: () => box, writeU64: () => box, writeS32: (n: number) => { id = n; }, writeU8: (n: number) => { v = n; }, readU8: () => v, add: () => box, readFloat: () => box.far, readS32: () => id, readPointer: () => box.ptr ?? null }; return box; } };

  /** The room answers now. */
  const answer = () => { for (const a of answers.splice(0)) a(); };
  return { grow, embody, born, flex, paws, solid, Water, Climb, Floor, Rig, grey, Wear, mic, restarts, shared, lamps, texts, sounds, told, answer, Photon, mode, TagManager, fog, scenery, thing, maps, screen, pipe, eyeScale, wire, walls, rays, physics, touch, seen, me, rigs, free, player, hand, tip, eyes, tagger, poller, net, photon, board, day, Day, Body, xr, canvas, time, Line, Stats, ikManager, ikSteps, skeletonSteps,
    active: (r: any[]) => { classes.get("VRRigCache")!.statics.ActiveRigs = r; }, voice: (r: any, on: boolean) => { r.rigContainer.Voice.IsSpeaking = on; } };
}
