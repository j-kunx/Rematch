import { drawing } from "./drawing.js";

export const freeSeat = () =>
  drawing("0 0 100 100", '<rect x="2" y="2" width="96" height="96" rx="12" class="seat-box" stroke-width="3" stroke-dasharray="7 7.8" stroke-linecap="round"/><path d="M50 36v28M36 50h28" class="seat-plus" stroke-width="5" stroke-linecap="round"/>');
