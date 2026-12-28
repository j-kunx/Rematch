import { choice, el, group, setText, slider, teamPicker, TEAMS, toggle } from "./lobby-parts.js";

const SUPPLIES = {
  none: ["Only shells", "Everyone has the same plain shell"],
  some: ["A few", "Three special weapons, and a new one every second round"],
  lots: ["Lots", "Six special weapons, and a new one every round"],
};

export default function tanks(act) {
  const save = (body) => act("settings", body);
  const together = toggle("Everyone aims at once", (on) => save({ together: on }), "All shots fly together, so nobody waits. Off: one tank after another");
  const seconds = slider("Time to aim", { min: 10, max: 90, step: 5, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  const health = slider("Health", { min: 50, max: 300, step: 25, text: String }, (n) => save({ health: n }));
  const wind = choice("Wind", [["none", "None"], ["breeze", "Breeze"], ["windy", "Windy"], ["storm", "Storm"]], (value) => save({ wind: value }), "Changes every turn");
  const weapons = choice("Special weapons", Object.entries(SUPPLIES).map(([id, [name]]) => [id, name]), (value) => save({ weapons: value }), " ");
  const weaponsHint = weapons.element.querySelector("small");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }), " ");
  const teamsHint = teams.element.querySelector("small");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Battle", together.element, seconds.element, health.element, wind.element, weapons.element),
        group("Teams", teams.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      together.show(lobby.together, isHost);
      seconds.show(lobby.seconds, isHost);
      health.show(lobby.health, isHost);
      wind.show(lobby.wind, isHost);
      weapons.show(lobby.weapons, isHost);
      setText(weaponsHint, SUPPLIES[lobby.weapons][1]);
      teams.show(lobby.teams, isHost);
      setText(teamsHint, lobby.teams ? "Shots hit your own team too. Small teams get stronger tanks" : "The last tank wins");
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks, isHost, room);
    },
  };
}
