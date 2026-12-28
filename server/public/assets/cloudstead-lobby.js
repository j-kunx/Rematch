import { choice, el, group, setText, slider, toggle } from "./lobby-parts.js";

const MAPS = {
  plateau: ["Plateau", "One solid piece of land"],
  eye: ["The eye", "A ring around open water"],
  twins: ["Twins", "Two lands and a narrow way between them"],
  crescent: ["Crescent", "A long, bent coast"],
  shards: ["Shards", "Another shape every time"],
  random: ["Surprise", "Any of the maps"],
};

export default function cloudstead(act) {
  const save = (body) => act("settings", body);
  const map = choice("Map", Object.entries(MAPS).map(([id, [name]]) => [id, name]), (value) => save({ map: value }), " ");
  const hint = map.element.querySelector("small");
  const target = slider("Stars to win", { min: 6, max: 14, text: String }, (n) => save({ target: n }));
  const seconds = slider("Time for each turn", { min: 30, max: 180, step: 15, text: (n) => `${n} s` }, (n) => save({ seconds: n }));
  const breezes = toggle("Breezes", (on) => save({ breezes: on }), "Rolls that give you nothing still help: three of them buy any good");
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", map.element, target.element,
          el("p", { className: "quiet" }, "For 2 to 6 players, best with 3 or 4. With more, the rest watches.")),
        group("Rules", seconds.element, breezes.element)),
    ],
    show(lobby, isHost) {
      map.show(lobby.map, isHost);
      setText(hint, MAPS[lobby.map][1]);
      target.show(lobby.target, isHost);
      seconds.show(lobby.seconds, isHost);
      breezes.show(lobby.breezes, isHost);
    },
  };
}
