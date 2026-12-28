import { randomInt } from "node:crypto";
import type { ServerResponse } from "node:http";
import { defaultBeatGuess, type BeatGuessSettings } from "./beatguess/settings.ts";
import { defaultGolf, type GolfSettings, type Teams } from "./golf/settings.ts";
import { defaultFuse, type FuseSettings } from "./fuse/settings.ts";
import type { Language } from "./geobingo/words.ts";
import { defaultGeoDuel, type GeoDuelSettings } from "./geoduel/settings.ts";
import { MODULE_IDS, MODULES, type ModuleId } from "./modules.ts";
import { defaultLuegen, type LuegenSettings } from "./luegen/settings.ts";
import { defaultPoker, type PokerSettings } from "./poker/settings.ts";
import { defaultScribble, type ScribbleSettings } from "./scribble/settings.ts";
import type { Avatar } from "./session.ts";
import { defaultWordhints, type WordhintsSettings } from "./wordhints/settings.ts";

export const GAMES = ["geobingo", "scribble", "beatguess", "fuse", "golf", "wordhints", "geoduel", "luegen", "poker", ...MODULE_IDS] as const;
export type GameId = (typeof GAMES)[number];
export const isModule = (game: GameId): game is ModuleId => Object.hasOwn(MODULES, game);
export type Person = { id: string; name: string; avatar: Avatar };
type Member = Person & { streams: Set<ServerResponse>; awayTimer?: NodeJS.Timeout | undefined };

export type Room = {
  readonly code: string;
  host: string;
  /** A host who dropped out and gets the role back on return. */
  awayHost?: string | undefined;
  readonly members: Map<string, Member>;
  readonly banned: Set<string>;
  game: GameId;
  language: Language;
  readonly scribble: ScribbleSettings;
  readonly beatguess: BeatGuessSettings;
  readonly fuse: FuseSettings;
  readonly wordhints: WordhintsSettings;
  readonly luegen: LuegenSettings;
  readonly poker: PokerSettings;
  readonly golf: GolfSettings;
  readonly geoduel: GeoDuelSettings;
  /** Settings of the games in modules.ts. */
  readonly more: Record<ModuleId, any>;
  /** Teams for all games that have them. */
  readonly teams: Teams;
  /** Which game each guest would like to play. */
  readonly proposals: Map<string, GameId>;
  playing: { game: GameId; url: string } | null;
  lastActive: number;
};

/** How many teams the chosen game has. 0: none. */
export const teamsOf = (room: Room): number => {
  if (isModule(room.game)) return MODULES[room.game].teams?.(room.more[room.game]) ?? 0;
  return room.game === "geoduel" ? 2 : room.golf.teams;
};

/** What the games need to know about a room. */
export type RoomEvents = {
  created(room: Room, host: Person): void;
  joined(room: Room, person: Person): void;
  left(room: Room, id: string): void;
  hostChanged(room: Room): void;
  closed(room: Room): void;
  /** The chosen game's settings, as shown in the lobby. */
  lobby(room: Room, isHost: boolean): object | undefined;
};

const defaultMore = () => Object.fromEntries(MODULE_IDS.map((id) => [id, MODULES[id].defaults()])) as Record<ModuleId, any>;
const MAX_PLAYERS = 24;
const MAX_ROOMS = 100;
const MAX_STREAMS = 6;
const IDLE_MS = 60 * 60 * 1000;
// No vowels, so codes never spell words, and nothing that looks like another letter.
const LETTERS = "BCDFGHJKLMNPQRSTVWXZ";

const send = (stream: ServerResponse, event: string, data: object) =>
  stream.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

/** Rooms people meet in. Everyone in a room keeps one live connection to it, also during games. */
export class Rooms {
  #rooms = new Map<string, Room>();
  #events: RoomEvents;
  #awayMs: number;
  #heartbeat: NodeJS.Timeout;

  constructor(events: RoomEvents, awayMs = 90_000) {
    this.#events = events;
    this.#awayMs = awayMs;
    // Proxies close connections that stay silent.
    this.#heartbeat = setInterval(() => this.#tick(), 25_000).unref();
  }

  #tick(): void {
    for (const room of this.#rooms.values()) {
      for (const member of room.members.values()) for (const stream of member.streams) stream.write(":\n\n");
      if (room.members.size) room.lastActive = Date.now();
      else if (Date.now() - room.lastActive > IDLE_MS) {
        this.#rooms.delete(room.code);
        this.#events.closed(room);
      }
    }
  }

  close(): void {
    clearInterval(this.#heartbeat);
    for (const room of this.#rooms.values()) {
      for (const member of room.members.values()) {
        clearTimeout(member.awayTimer);
        for (const stream of member.streams) stream.end();
      }
    }
    this.#rooms.clear();
  }

  get(code: unknown): Room | undefined {
    return typeof code === "string" ? this.#rooms.get(code.toUpperCase()) : undefined;
  }

  create(host: Person, language: Language): Room | undefined {
    if (this.#rooms.size >= MAX_ROOMS) return;
    let code: string;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
    while (this.#rooms.has(code));
    const room: Room = {
      code, host: host.id, members: new Map(), banned: new Set(),
      game: "geobingo", language, scribble: defaultScribble(), beatguess: defaultBeatGuess(), fuse: defaultFuse(), wordhints: defaultWordhints(), luegen: defaultLuegen(), poker: defaultPoker(),
      golf: defaultGolf(), geoduel: defaultGeoDuel(), more: defaultMore(), teams: new Map(), proposals: new Map(), playing: null, lastActive: Date.now(),
    };
    this.#rooms.set(code, room);
    this.#events.created(room, host);
    return room;
  }

  /** Joins the person and keeps `stream` updated until it closes. */
  connect(room: Room, person: Person, stream: ServerResponse): void {
    stream.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    });
    const refuse = (message: string) => {
      send(stream, "gone", { message });
      stream.end();
    };
    if (room.banned.has(person.id)) return refuse("The host removed you from this room.");
    let member = room.members.get(person.id);
    if (!member && room.members.size >= MAX_PLAYERS) return refuse("This room is full.");
    if (member && member.streams.size >= MAX_STREAMS) return refuse("This room is open in too many tabs.");

    for (const other of this.#rooms.values()) {
      if (other !== room) this.leave(other, person.id, "You joined another room.");
    }
    const isNew = !member;
    if (!member) {
      member = { ...person, streams: new Set() };
      room.members.set(person.id, member);
    }
    const joined = member;
    joined.name = person.name;
    joined.avatar = person.avatar;
    clearTimeout(joined.awayTimer);
    joined.streams.add(stream);
    stream.once("close", () => {
      joined.streams.delete(stream);
      if (joined.streams.size || room.members.get(person.id) !== joined) return;
      joined.awayTimer = setTimeout(() => this.#timeOut(room, person.id), this.#awayMs).unref();
      this.update(room);
    });

    if (isNew) this.#events.joined(room, person);
    // The creator is host before arriving. Otherwise someone present has to be in charge.
    if (room.awayHost === person.id) this.#setHost(room, person.id);
    else if (!room.members.has(room.host)) {
      room.awayHost ??= room.host;
      this.#setHost(room, person.id, true);
    }
    this.update(room);
  }

  #timeOut(room: Room, id: string): void {
    const wasHost = room.host === id;
    this.leave(room, id);
    if (wasHost) room.awayHost = id;
  }

  /** Removes someone. With a message, their open pages are told why. */
  leave(room: Room, id: string, message = "You left the room."): void {
    const member = room.members.get(id);
    if (!member) return;
    room.members.delete(id);
    room.proposals.delete(id);
    clearTimeout(member.awayTimer);
    if (room.awayHost === id) room.awayHost = undefined;
    for (const stream of member.streams) {
      send(stream, "gone", { message });
      stream.end();
    }
    this.#events.left(room, id);
    if (room.host === id) {
      const all = [...room.members.values()];
      const next = all.find((m) => m.streams.size) ?? all[0];
      if (next) this.#setHost(room, next.id);
    }
    if (!room.members.size) room.playing = null;
    this.update(room);
  }

  /** Signing out leaves every room. */
  leaveAll(id: string): void {
    for (const room of this.#rooms.values()) this.leave(room, id);
  }

  kick(room: Room, id: string): boolean {
    if (id === room.host || !room.members.has(id)) return false;
    room.banned.add(id);
    this.leave(room, id, "The host removed you from this room.");
    return true;
  }

  #setHost(room: Room, id: string, keepAwayHost = false): void {
    room.host = id;
    room.proposals.delete(id); // Hosts just pick
    if (!keepAwayHost) room.awayHost = undefined;
    this.#events.hostChanged(room);
  }

  makeHost(room: Room, id: string): boolean {
    if (!room.members.has(id)) return false;
    this.#setHost(room, id);
    this.update(room);
    return true;
  }

  /** Shows a new name or character in every room. */
  updatePerson({ id, name, avatar }: Person): void {
    for (const room of this.#rooms.values()) {
      const member = room.members.get(id);
      if (!member) continue;
      member.name = name;
      member.avatar = avatar;
      this.update(room);
    }
  }

  /** Sends the current state to everyone in the room. */
  update(room: Room): void {
    room.lastActive = Date.now();
    const state = {
      code: room.code,
      host: room.host,
      members: [...room.members.values()].map((m) => ({
        id: m.id, name: m.name, avatar: m.avatar, online: m.streams.size > 0,
      })),
      maxPlayers: MAX_PLAYERS,
      game: room.game,
      language: room.language,
      proposals: Object.fromEntries(room.proposals),
      playing: room.playing,
    };
    for (const member of room.members.values()) {
      const lobby = this.#events.lobby(room, member.id === room.host);
      for (const stream of member.streams) send(stream, "state", { ...state, lobby, you: member.id });
    }
  }
}
