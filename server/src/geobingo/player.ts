import type { Socket } from "socket.io";
import type Game from "./game.ts";

export default class Player {
  readonly id: string;
  name: string;
  lobby: Game | undefined;
  lastSeen = Date.now();
  readonly sockets = new Set<Socket>();

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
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
