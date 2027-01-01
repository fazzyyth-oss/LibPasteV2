import type { Double } from "./double.ts";
import type { Fist } from "./fist.ts";
import type { Fix } from "./flips.ts";
import type { Quat, V3 } from "./math.ts";
import type { Signs } from "./marks.ts";
import type { Moves, Trick } from "./share.ts";
import type { Note } from "./speaker.ts";
import type { Rgba } from "./mesh.ts";

export type Side = "left" | "right";
export const other = (side: Side): Side => (side === "left" ? "right" : "left");
/** From the spot that the whole gorilla turns around to the top of its back. */
export const NECK: V3 = [0, -0.035, -0.175];
export interface Pose { pos: V3; rot: Quat }
/** A hand that can hold something. size is how big the gorilla is and real is false when the game does not show its fingers. */
export interface Palm extends Pose { size: number; fist: Fist; real: boolean }

/** How a player stands there right now. root is what the whole gorilla turns around. raw is the last place that came over the internet. The game slides everyone to that. */
export interface Stance { root: Pose; head: Pose; hands: V3[] | null; size: number; raw?: V3 | null }

/** Quest or Steam and so on. It is only sure when the game itself says it. */
export interface Platform { name: string; sure: boolean }

/** Someone who shares that they use this client. The cape is one of the ones that come with it. */
export interface User { version: string; cape: string | null; knife?: Knife; emoji?: string; trick?: Trick; dance?: Moves }
export interface Knife { kind: string; skin: string; side: Side; grip: number; fix?: Fix }

export interface Player {
  /** Stays the same while this player is in the room. */
  key: string;
  /** The same in every room. Empty while it is not known. It never shows up anywhere. */
  id: string;
  /** Goes up every time something below changes. */
  rev: number;
  name: string;
  color: Rgba;
  /** Colour the way the game's computer shows it from 0 to 9. */
  code: string;
  local: boolean;
  host: boolean;
  /** Null while it is still being checked. */
  platform: Platform | null;
  fps: number | null;
  ping: number | null;
  talking: boolean;
  /** Null when this player cannot be muted. */
  muted: boolean | null;
  /** Null for everyone who does not share it. */
  client?: User | null;
}

export interface Room { code: string; players: number; max: number; priv: boolean; mode: string; region: string }

export type Feature = "soundboard" | "players" | "mute" | "leave" | "join" | "time" | "weather" | "battery" | "ping" | "checker" | "pointer"
  | "lidar" | "leaves" | "fog" | "tagged" | "touch" | "rate" | "resolution" | "wheel" | "capes" | "share" | "light" | "boards" | "sounds" | "stick";

/** Everything the client reads from the game. Nothing in here moves you or touches other players. */
export interface World {
  /** Has to run first in every frame. False while the game is still loading. The FPS are your own. */
  begin(now: number, fps: number): boolean;
  hand(side: Side): Pose;
  finger(side: Side): V3;
  /** The little ball that presses buttons. It always sits in the same place on the hand no matter what the fingers do. */
  ball(side: Side): V3;
  head(): Pose | null;
  /** Size of the player. It changes in some maps. */
  scale(): number;
  button(side: Side): boolean;
  /** X on the left controller or A on the right one. */
  primary(side: Side): boolean;
  /** How far grip and trigger are pressed from 0 to 1. */
  squeeze(side: Side): { grip: number; trigger: number };
  /** Where the thumbstick points from -1 to 1 and if it is pressed in. Null when the game does not tell. */
  stick(side: Side): { x: number; y: number; down: boolean } | null;
  /** Starts to build a second gorilla that looks like this player. Only you see it. "me" is you. Null when that does not work here. */
  double(key: string): Double | null;
  /** Meters to the first wall in that direction. It is far when nothing is there and null when the game cannot tell. */
  wall(from: V3, direction: V3, far: number): number | null;
  /** What it takes to ask for walls from C. The numbers say where the answer has its parts. Null when the game cannot tell. */
  rays(): { method: NativePointer; mask: number; point: number; normal: number; distance: number } | null;
  /** True while your own hand touches something. Null when the game does not tell. */
  touching(side: Side): boolean | null;
  buzz(side: Side): void;
  /** The first few sounds come from the game and the others are ours. */
  click(sound: number, side: Side, note?: Note): void;
  /** A short sound of ours that only you hear. make draws it once and without a volume it only gets ready. */
  ring?(id: string, make: () => Float32Array, rate: number, loud: number): void;
  /** Gets a sound ready while nobody waits for it. */
  prepare?(sound: number, note: Note, data: Float32Array): void;

  /** You and everyone in the room. The list stays fresh for as long as someone keeps asking for it. */
  players(): Player[];
  /** Spot above a player's head. */
  above(key: string): V3 | null;
  /** Middle of a player's head and how big that player is. */
  body(key: string): { pos: V3; size: number } | null;
  /** Both hands of another player. Null when the game does not tell. */
  arms(key: string): V3[] | null;
  /** The hand of another player turned the same way as your own hands. Null until that can be worked out. */
  grasp(key: string, side: Side): Pose | null;
  /** The palm of a gorilla and what fits in there. "me" is you. */
  palm(key: string, side: Side): Palm | null;
  /** Closes the index and the middle finger and the thumb from 0 to 1. It only looks like that for you. Null gives them back to the game. */
  curl(key: string, side: Side, fingers: V3 | null): void;
  /** The tip of a player's nose. */
  nose(key: string): { pos: V3; size: number } | null;
  /** The top of a player's back and which way the body faces. "me" is you. */
  back(key: string): (Pose & { size: number }) | null;
  /** Shows this small text to everyone in the room or takes it away with null. True once the room has it like that. */
  announce(text: string | null, name?: string): boolean;
  /** A small text that someone else told the room. Null when there is none. */
  note(key: string, name: string): string | null;
  /** The number of a player in this room. "me" is you. Null when nobody knows. */
  actor(key: string): number | null;
  /** True when this player is it or infected. "me" is you. Null when the mode has no tagging. */
  tagged(key: string): boolean | null;
  /** Asks the game to tag this player the same way a hand tag does. True when the game accepted the request. */
  tag?(key: string): boolean;
  /** Everything a player's game told the room about its mods. Null when it cannot be read. */
  signs(key: string): Signs | null;
  /** Body and head and hands of a player at once. "me" is you. */
  stance(key: string): Stance | null;
  /** True while a rope or a board or a moving floor or someone's hand takes this player along. */
  carried(key: string): boolean;
  /** True when this player is in the same map as you and both the map and the mode have nothing that makes people fly. Null when nobody knows. */
  plain(key: string): boolean | null;
  /** True when there is nothing solid that close. Null when the game cannot tell. */
  clear(pos: V3, radius: number): boolean | null;
  /** What is special about a place. lift is wind or water or something to hold on to and fast is a floor that makes jumps faster. */
  ground(pos: V3, radius: number): { lift: boolean; fast: boolean } | null;
  /** The fastest jump in meters per second that the mode allows this player. */
  jump(key: string): number | null;
  /** The number of whoever tagged this player last. Null when the game does not say. */
  taggedBy(key: string): number | null;
  /** True when this player wears something that the account does not have. Null when nobody knows. */
  borrowed(key: string): boolean | null;
  /** Keeps an eye out for messages that only cheat menus send. */
  listen(on: boolean): void;
  mute(key: string, value: boolean): boolean;

  room(): Room | null;
  leave(): boolean;
  join(code: string): boolean;
  ping(): number | null;
  battery(): number | null;

  /** Only changes what you see. Null gives it back to the game. */
  setTime(slot: number | null): void;
  setRain(rain: boolean | null): void;
  /** Hides the leaves on your own screen. Has to be called in every frame because it works in small steps. */
  hideLeaves(on: boolean): void;
  /** How many leaves are hidden and if it still looks for more. */
  leafCount(): { hidden: number; busy: boolean };
  hideFog(on: boolean): void;
  /** Hides the sky of the game so ours can be seen. Has to be called in every frame. */
  hideSky(on: boolean): void;
  /** True when the sky of the game around you is really gone. Ours has to stay close as long as nobody knows that. */
  skyOpen(): boolean;
  /** Your eyes see nothing closer than near and nothing behind far. Both in meters. */
  sight(): { near: number; far: number };
  /** Turns the game's own lights to this colour. Null gives them back. */
  setLight(color: Rgba | null): void;
  /** Writes on the boards of the map. Null brings the old text back. */
  setBoards(title: string | null, text: string): void;
  /** How many boards there are. Null while it still looks. */
  boardCount(): number | null;
  /** Lets go of everything that makes a sound. */
  quiet(): void;
  /** Lets go of everything it found in the maps. */
  forget?(): void;
  /** Sends a sound through your own voice chat at 24000 numbers per second. selfData is what you hear when it differs from what others get. Null gives your mic back. */
  speak(data: Float32Array | null, hear: boolean, selfData?: Float32Array): "ok" | "muted" | "no";
  /** Restarts the microphone and voice chain without touching the mute or push to talk settings. */
  fixVoice?(): { ok: boolean; message: string };

  /** Every refresh rate that the headset offers to this game. */
  rates(): number[];
  rate(): number | null;
  setRate(hz: number): boolean;
  /** Compared to what the game wants. Null gives it back to the game. */
  setResolution(factor: number | null): void;

  openUrl(url: string): boolean;
  can(feature: Feature): boolean;
}
