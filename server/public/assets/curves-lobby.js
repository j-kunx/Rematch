import { choice, el, group, TEAMS, teamPicker } from "./lobby-parts.js";

const POINTS = [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200];

export default function curves(act) {
  const save = (body) => act("settings", body);
  const speed = choice("Speed", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]], (value) => save({ speed: value }));
  const powerups = choice("Power-ups", [["off", "Off"], ["few", "A few"], ["many", "Lots"]], (value) => save({ powerups: value }), "Faster, thicker, reversed controls and more");
  const target = choice("Points to win", [[0, "By player count"], ...POINTS.map((n) => [n, n])], (value) => save({ target: Number(value) }), "With a lead of 2");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }), "Points are added up. Teammates still crash into each other.");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", speed.element, powerups.element, target.element,
          el("p", { className: "quiet" }, "Steer with the arrow keys or A and D. On a phone, hold the left or right half of the screen.")),
        group("Teams", teams.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      speed.show(lobby.speed, isHost);
      powerups.show(lobby.powerups, isHost);
      target.show(lobby.target, isHost);
      teams.show(lobby.teams, isHost);
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks, isHost, room);
    },
  };
}
