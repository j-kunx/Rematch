import { choice, el, group, slider, TEAMS, teamPicker, toggle } from "./lobby-parts.js";

export default function turf(act) {
  const save = (body) => act("settings", body);
  const minutes = slider("Time", { min: 1, max: 10, text: (n) => `${n} min` }, (n) => save({ minutes: n }));
  const comeback = toggle("Come back", (on) => save({ comeback: on }), "If this is off, the last one on the land wins");
  const speed = choice("Speed", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]], (value) => save({ speed: value }));
  const size = choice("Land", [["small", "Small"], ["normal", "Normal"], ["large", "Large"]], (value) => save({ size: value }), "It also grows with the number of players");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }), "Teams share their land and cannot catch each other");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", minutes.element, comeback.element),
        group("Land", speed.element, size.element),
        group("Teams", teams.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      minutes.show(lobby.minutes, isHost);
      comeback.show(lobby.comeback, isHost);
      speed.show(lobby.speed, isHost);
      size.show(lobby.size, isHost);
      teams.show(lobby.teams, isHost);
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks ?? {}, isHost, room);
    },
  };
}
