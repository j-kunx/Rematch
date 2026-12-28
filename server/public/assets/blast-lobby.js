import { choice, el, group, slider, TEAMS, teamPicker, toggle } from "./lobby-parts.js";

export default function blast(act) {
  const save = (body) => act("settings", body);
  const rounds = slider("Rounds to win", { min: 1, max: 10, text: String }, (n) => save({ rounds: n }));
  const seconds = slider("Walls close in after", { min: 30, max: 300, step: 15, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  const revenge = toggle("Revenge", (on) => save({ revenge: on }), "Whoever is out throws bombs from the edge");
  const crates = choice("Crates", [["few", "Few"], ["normal", "Normal"], ["many", "Many"]], (value) => save({ crates: value }));
  const items = choice("Power-ups", [["none", "None"], ["few", "Few"], ["normal", "Normal"], ["many", "Many"]], (value) => save({ items: value }), "Bombs, flames, boots, kick, glove, remote");
  const skulls = toggle("Skulls", (on) => save({ skulls: on }), "A short curse that you pass on by touching someone");
  const teams = choice("Teams", [[0, "Everyone alone"], [2, "2 teams"], [3, "3 teams"], [4, "4 teams"]], (value) => save({ teams: Number(value) }), "Your flames hurt your own team too");
  const picker = teamPicker(act, TEAMS);
  const mix = el("button", { type: "button", className: "link" }, "Shuffle teams");
  mix.addEventListener("click", () => act("shuffle"));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Round", rounds.element, seconds.element, revenge.element),
        group("Arena", crates.element, items.element, skulls.element),
        group("Teams", teams.element, picker.element, mix)),
    ],
    show(lobby, isHost, _language, room) {
      rounds.show(lobby.rounds, isHost);
      seconds.show(lobby.seconds, isHost);
      revenge.show(lobby.revenge, isHost);
      crates.show(lobby.crates, isHost);
      items.show(lobby.items, isHost);
      skulls.show(lobby.skulls, isHost);
      skulls.element.hidden = lobby.items === "none";
      teams.show(lobby.teams, isHost);
      mix.hidden = !lobby.teams || !isHost;
      picker.show(lobby.teams, lobby.picks ?? {}, isHost, room);
    },
  };
}
