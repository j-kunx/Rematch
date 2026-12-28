type PlayerState = { id: string; name: string; avatar: number[]; online: boolean };

export class Player {
  id: string;
  name: string;
  avatar: number[];
  online: boolean;

  constructor(state: PlayerState) {
    this.updateSelf(state);
  }

  updateSelf(state: PlayerState) {
    this.id = state.id;
    this.name = state.name;
    this.avatar = state.avatar;
    this.online = state.online;
  }
}
