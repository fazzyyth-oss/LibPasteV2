import { attempt, cls, findMoved, log, warnOnce } from "./il2.ts";
import { missingForPictures } from "./unity.ts";

/** Per frame callbacks from best to worst. The first ones run late so the menu does not lag behind the hand. */
const FRAME_HOOKS: [string, string][] = [
  ["UnityEngine.Canvas", "SendWillRenderCanvases"],
  ["GorillaTagger", "LateUpdate"],
  ["GorillaLocomotion.GTPlayer", "LateUpdate"],
  ["UnityEngine.EventSystems.EventSystem", "Update"],
];

/** Hooks one per frame callback and moves to the next one if it never fires. Returns a function that removes it. */
export function hookFrames(onFrame: () => void): () => void {
  let index = -1, ticks = 0, last = -1, listener: InvocationListener | null = null;
  const next = () => {
    listener?.detach();
    listener = null;
    for (let tries = 0; tries < FRAME_HOOKS.length && !listener; tries++) {
      index = (index + 1) % FRAME_HOOKS.length;
      const [klass, name] = FRAME_HOOKS[index], fn = cls(klass)?.fn(name, 0);
      if (!fn) continue;
      listener = attempt(`hook ${klass}.${name}`, () => Interceptor.attach(fn.address, {
        onEnter() {
          if (ticks++ === 0) log(`frame hook ${klass}.${name}`);
          // The game can force an extra canvas update in the middle of a frame.
          const count = attempt("frame count", () => cls("UnityEngine.Time")?.get("frameCount"));
          if (typeof count === "number") { if (count === last) return; last = count; }
          attempt("frame", onFrame);
        },
      })) ?? null;
    }
    Interceptor.flush();
    if (!listener) warnOnce("no frame hook found");
  };
  next();
  const timer = setInterval(() => { if (ticks) clearInterval(timer); else next(); }, 8000);
  return () => { clearInterval(timer); listener?.detach(); Interceptor.flush(); };
}

/** Names with a | have a backup so only one of them has to be there. */
const WANTED: Record<string, string[]> = {
  "GorillaTagger": ["Instance|_instance", "leftHandTransform", "rightHandTransform", "leftHandTriggerCollider", "rightHandTriggerCollider", "mainCamera", "offlineVRRig", "StartVibration", "LateUpdate"],
  "GorillaLocomotion.GTPlayer": ["Instance|_instance", "scale|nativeScale", "GetControllerTransform", "IsHandTouching", "locomotionEnabledLayers", "LateUpdate"],
  "ControllerInputPoller": ["instance", "leftControllerSecondaryButton", "rightControllerSecondaryButton", "leftControllerPrimaryButton", "rightControllerPrimaryButton", "leftControllerGripFloat", "rightControllerGripFloat", "leftControllerIndexFloat", "rightControllerIndexFloat", "leftControllerPrimary2DAxis", "rightControllerPrimary2DAxis"],
  "VRRigCache": ["ActiveRigs|m_activeRigs"],
  "VRRig": ["Creator|creator", "playerNameVisible", "playerColor", "fps", "rigContainer", "head", "leftHand", "rightHand", "scaleFactor", "PlayHandTapLocal", "InitializedCosmetics|initializedCosmetics", "_playerOwnedCosmetics|concatStringOfCosmeticsAllowed", "currentRankedSubTierPC", "SpeakingLoudness", "syncPos", "zoneEntity", "grabbedRopeIndex", "mountedMovingSurfaceId", "taggedById", "cosmeticSet", "IsItemAllowed", "leftIndex", "rightIndex", "leftMiddle", "rightMiddle", "leftThumb", "rightThumb", "mainSkin", "bodyRenderer"],
  "GorillaIK": ["initialUpperLeft", "initialLowerLeft", "initialUpperRight", "initialLowerRight"],
  "GorillaBodyRenderer": ["bodyDefault", "bodyNoHead", "_bodyType", "cosmeticBodyType"],
  "VRMapIndex": ["fingerBone1", "fingerBone3", "startingAngle1", "closedAngle1", "calcT"],
  "VRMapMiddle": ["fingerBone1", "fingerBone3", "startingAngle1", "closedAngle1", "calcT"],
  "VRMapThumb": ["fingerBone1", "fingerBone2", "startingAngle1", "closedAngle1", "calcT"],
  "TransformFollow": ["transformToFollow", "offset"],
  "RigContainer": ["PlayerStats|m_playerStats", "Voice", "SetMuted", "IsMutedFor|Muted", "hasManualMute"],
  "PunNetPlayer": ["PlayerRef|GetPlayerRef"],
  "Photon.Realtime.Player": ["CustomProperties", "SetCustomProperties"],
  "ExitGames.Client.Photon.Hashtable": [".ctor", "set_Item", "Remove"],
  "Photon.Realtime.LoadBalancingClient": ["OnEvent"],
  "ExitGames.Client.Photon.EventData": ["Code", "sender"],
  "NetPlayer": ["UserId", "NickName", "ActorNumber", "IsLocal", "IsMasterClient"],
  "NetworkSystem": ["Instance", "InRoom", "RoomName", "RoomPlayerCount", "SessionIsPrivate", "GameModeString", "CurrentRegion", "GetPlayerPlatform", "ReturnToSinglePlayer", "LocalPlayer|GetLocalPlayer"],
  "Photon.Pun.PhotonNetwork": ["CurrentRoom", "GetPing", "NetworkingClient", "LocalPlayer"],
  "GorillaScoreboardTotalUpdater": ["allScoreboardLines"],
  "GorillaPlayerScoreboardLine": ["linePlayer", "playerVRRig", "muteButton", "PressButton"],
  "GorillaNetworking.GorillaComputer": ["instance", "roomToJoin", "ProcessRoomState"],
  "BetterDayNightManager": ["instance", "OnPlayerJoined", "SetTimeOfDay", "ClearTimeOfDay", "UpdateTimeOfDay", "currentSetting", "lastSentTimeIndex", "SetFixedWeather", "ClearFixedWeather", "overrideWeather", "overrideWeatherType"],
  "GorillaGameManager": ["instance", "slowJumpLimit", "fastJumpLimit"],
  "GorillaGameModes.GameMode": ["ReportTag"],
  "GreyZoneManager": ["Instance", "GreyZoneActive"],
  "GorillaTagManager": ["currentInfected", "currentIt", "isCurrentlyTag"],
  "UnityEngine.RenderSettings": ["fog"],
  "UnityEngine.Rendering.GraphicsSettings": ["currentRenderPipeline"],
  "UnityEngine.Object": ["FindObjectsOfType|FindObjectsByType"],
  "UnityEngine.SceneManagement.SceneManager": ["sceneCount", "GetSceneAt"],
  "UnityEngine.SceneManagement.Scene": ["GetRootGameObjects", "isLoaded"],
  "OVRPlugin": ["systemDisplayFrequency", "systemDisplayFrequenciesAvailable"],
  "Unity.XR.Oculus.Performance": ["TryGetAvailableDisplayRefreshRates", "TryGetDisplayRefreshRate", "TrySetDisplayRefreshRate"],
  "UnityEngine.Video.VideoPlayer": ["set_url"],
  "UnityEngine.Canvas": ["SendWillRenderCanvases", "GetDefaultCanvasMaterial"],
  "UnityEngine.EventSystems.EventSystem": ["Update"],
  "UnityEngine.XR.InputDevices": ["GetDeviceAtXRNode", "TryGetFeatureValue_bool"],
  "UnityEngine.Physics": ["Raycast", "CheckSphere|OverlapSphereNonAlloc|OverlapSphere"],
  "UnityEngine.RaycastHit": ["m_Distance", "m_Point", "m_Normal"],
  "UnityEngine.AudioSource": ["mute", "PlayOneShot"],
  "UnityEngine.Time": ["frameCount"],
  "UnityEngine.SystemInfo": ["batteryLevel"],
  "UnityEngine.Application": ["OpenURL"],
  "UnityEngine.QualitySettings": ["activeColorSpace"],
  "UnityEngine.Shader": ["Find", "GetGlobalColor"],
  "GameLightingManager": ["instance", "SetCustomDynamicLightingEnabled", "SetAmbientLightDynamic", "customVertexLightingEnabled"],
  "TMPro.TMP_Text": ["text"],
  "UnityEngine.AudioClip": ["Create", "SetData"],
  "UnityEngine.Camera": ["main", "nearClipPlane", "farClipPlane"],
  "UnityEngine.ImageConversion": ["LoadImage"],
  "UnityEngine.Material": [".ctor", "set_renderQueue", "SetFloat", "SetTexture|set_mainTexture"],
  "UnityEngine.Mesh": [".ctor", "Clear", "set_vertices", "set_colors", "set_triangles", "set_uv|SetUVs"],
  "UnityEngine.Texture2D": [".ctor"],
  "UnityEngine.MeshFilter": ["set_sharedMesh", "get_sharedMesh"],
  "UnityEngine.SkinnedMeshRenderer": ["get_sharedMesh", "set_sharedMesh", "get_bones", "set_bones"],
  "UnityEngine.LayerMask": ["NameToLayer"],
  "UnityEngine.Renderer": ["get_sharedMaterials|GetSharedMaterialArray", "set_sharedMaterials|SetMaterialArray", "set_forceRenderingOff", "set_sharedMaterial", "set_sortingOrder", "enabled", "set_enabled", "sharedMaterial", "bounds"],
  "UnityEngine.GameObject": [".ctor", "AddComponent", "SetActive", "get_transform", "GetComponentsInChildren"],
  "UnityEngine.Transform": ["GetChild", "childCount", "get_position", "get_rotation", "set_position", "set_rotation", "set_localScale", "get_position_Injected", "set_position_Injected", "set_localRotation", "set_localPosition", "get_parent", "SetParent|set_parent"],
};

/** Logs what this game version has so a broken update can be fixed without sending any game files. */
export function report(game: string) {
  log(`unity ${Il2Cpp.unityVersion} / game ${game} / ${Process.arch}`);
  findMoved(Object.keys(WANTED));
  let missing = 0;
  for (const [name, members] of Object.entries(WANTED)) {
    const klass = cls(name);
    if (!klass) { missing++; log(`MISSING class ${name}`); continue; }
    const have = new Set<string>();
    for (let k: Il2Cpp.Class | null = klass.raw; k; k = k.parent) { for (const m of k.methods) have.add(m.name); for (const f of k.fields) have.add(f.name); }
    const lost = members.filter(m => !m.split("|").some(n => have.has(n) || have.has(`get_${n}`) || have.has(`<${n}>k__BackingField`)));
    missing += lost.length;
    log(lost.length ? `MISSING ${name}: ${lost.join(" ")}` : `ok ${name}`);
    // The full class goes in the log so the new name can be found.
    if (lost.length) attempt(`dump ${name}`, () => log(`${klass.raw}`));
  }
  // The inputs of these changed between versions.
  for (const [name, members] of [["BetterDayNightManager", ["SetTimeOfDay", "ClearTimeOfDay", "OnPlayerJoined"]], ["Photon.Realtime.Player", ["SetCustomProperties"]], ["UnityEngine.ImageConversion", ["LoadImage"]], ["RigContainer", ["SetMuted", "IsMutedFor"]], ["GorillaPlayerScoreboardLine", ["PressButton"]]] as const)
    attempt(`inputs of ${name}`, () => { for (const m of members) for (const fn of cls(name)?.all(m) ?? []) log(`inputs ${fn.sign}`); });
  attempt("pictures", () => { const no = missingForPictures(); log(no.length ? `MISSING for capes: ${no.join(" and ")}` : "capes are fine"); });
  log(missing ? `check done with ${missing} missing (some have backups)` : "check done and everything was found");
}
