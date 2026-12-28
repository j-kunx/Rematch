import { NormalGame } from "./NormalGame";
import { Player } from "./Player";
import socket from "./socket";
import { WritableClass } from "../helpers/WriteableClass";

// dont forget to refresh if you want things to update reactivly

export class Api extends WritableClass {
  player: Player;
  game?: NormalGame;
  timeDelta = 0;

  constructor() {
    super();
    socket.on("update", (state) => this.apply(state));
    socket.on("connect", () => {
      socket.emit("init", (response: any) => {
        this.timeDelta = Date.now() - response.time;
        this.apply(response.playerAndGame);
      });
    });
  }

  apply([player, game]: [any, any]) {
    if (this.player) this.player.updateSelf(player);
    else this.player = new Player(player);

    if (!game) this.game = undefined;
    else if (this.game) this.game.updateGamePhase(game);
    else this.game = new NormalGame(game);

    this.refresh();
  }

  getHost = (playerId = this.player?.id) =>
    Boolean(playerId) && this.game?.currentPhase.host.id === playerId;

  get isHost() {
    return this.getHost();
  }
}

export const api = new Api();
