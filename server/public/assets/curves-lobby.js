import { choice, el, group, slider, TEAMS, teamPicker, toggle } from "./lobby-parts.js";

export default function curves(act) {
  const save = (body) => act("settings", body);
  const minutes = slider("Time", { min: 1, max: 15, text: (n) => `${n} min` }, (n) => save({ minutes: n }));
  const comeback = toggle("Come back", (on) => save({ comeback: on }), "If this is off, the last one alive wins");
  const bots = slider("Computer snakes", { min: 0, max: 15, text: (n) => (n ? String(n) : "None") }, (n) => save({ bots: n }));
  const speed = choice("Speed", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]], (value) => save({ speed: value }));
  const size = choice("Arena", [["small", "Small"], ["normal", "Normal"], ["large", "Large"]], (value) => save({ size: value }), "It also grows with the number of snakes");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }), "Lengths are added up. Teammates can pass through each other.");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", minutes.element, comeback.element,
          el("p", { className: "quiet" }, "Steer with the mouse, the arrow keys or WASD. Hold the mouse button or space to sprint, which costs length.")),
        group("Arena", bots.element, speed.element, size.element),
        group("Teams", teams.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      minutes.show(lobby.minutes, isHost);
      comeback.show(lobby.comeback, isHost);
      bots.show(lobby.bots, isHost);
      speed.show(lobby.speed, isHost);
      size.show(lobby.size, isHost);
      teams.show(lobby.teams, isHost);
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks ?? {}, isHost, room);
    },
  };
}
