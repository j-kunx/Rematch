import type { Socket } from "socket.io";
import { PARTS, type Avatar } from "../session.ts";
import type Game from "./game.ts";

export default class Player {
  readonly id: string;
  name: string;
  avatar: Avatar;
  lobby: Game | undefined;
  lastSeen = Date.now();
  readonly sockets = new Set<Socket>();

  constructor(id: string, name: string, avatar: Avatar = PARTS.map(() => 0)) {
    this.id = id;
    this.name = name;
    this.avatar = avatar;
  }

  get online(): boolean {
    return this.sockets.size > 0;
  }

  sendState(): void {
    for (const socket of this.sockets) socket.emit("update", this.state());
  }

  state() {
    return [{ id: this.id, name: this.name, online: this.online }, this.lobby?.toGameState()] as const;
  }
}
