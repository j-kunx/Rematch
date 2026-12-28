type PlayerState = { id: string; name: string; online: boolean };

export class Player {
  id: string;
  name: string;
  online: boolean;

  constructor(state: PlayerState) {
    this.updateSelf(state);
  }

  updateSelf(state: PlayerState) {
    this.id = state.id;
    this.name = state.name;
    this.online = state.online;
  }
}
