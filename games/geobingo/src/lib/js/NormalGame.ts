import socket from "./socket";
import { showToast } from "./toast";
import type Game from "../../../../../server/src/geobingo/game";

type GameObj = ReturnType<Game["toGameState"]>;
type StateOf<P extends GameObj["gamePhase"]> = Extract<GameObj, { gamePhase: P }>;

const toastOnError = ({ error }: { error?: string }) => {
  if (error) showToast(error);
};

/** Copies the server state onto the phase, so components can read it directly. */
class Phase {
  constructor(gameObj: GameObj) {
    this.update(gameObj);
  }
  update(gameObj: GameObj) {
    Object.assign(this, gameObj);
  }
}

export interface Lobby extends StateOf<"lobby"> {}
export class Lobby extends Phase {}

export interface Ingame extends StateOf<"ingame"> {}
export class Ingame extends Phase {
  addCapture(i: number, pano: any) {
    socket.emit("capture", i, pano, toastOnError);
  }
  endGame() {
    socket.emit("endGame");
  }
}

export interface VotingPhase extends StateOf<"gameover"> {}
export class VotingPhase extends Phase {
  setCaptureIndex(newVal: number) {
    socket.emit("setCaptureIndex", newVal);
  }
  switchExtraVoteCapture(val: boolean, i: number) {
    socket.emit("extraPoint", val, i);
  }
  hideCapture(i: number) {
    socket.emit("hideCapture", i);
  }
  removeCapture(val: boolean, i: number) {
    socket.emit("removeCapture", val, i);
  }
  goToScore() {
    socket.emit("score");
  }
  vote(vote: "keep" | "remove", index: number) {
    socket.emit("vote", vote, index);
  }
}

export interface Score extends StateOf<"score"> {}
export class Score extends Phase {
  goToLobby() {
    socket.emit("nextRound");
  }
  backToGameOver() {
    socket.emit("backToVoting");
  }
}

const PHASES = {
  lobby: ["lobby", Lobby],
  ingame: ["ingame", Ingame],
  gameover: ["votingphase", VotingPhase],
  score: ["score", Score],
} as const;

export class NormalGame {
  currentPhase: any;
  currentPhaseString: (typeof PHASES)[keyof typeof PHASES][0];

  constructor(gameObj: GameObj) {
    this.updateGamePhase(gameObj);
  }

  makeHost(playerId: string) {
    socket.emit("makeHost", playerId);
  }
  kick(playerId: string) {
    socket.emit("kick", playerId);
  }

  updateGamePhase(gameObj: GameObj) {
    const [name, PhaseClass] = PHASES[gameObj.gamePhase];
    this.currentPhaseString = name;
    if (this.currentPhase instanceof PhaseClass) this.currentPhase.update(gameObj);
    else this.currentPhase = new PhaseClass(gameObj);
  }
}
