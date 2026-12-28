import { choice, el, group, language, setText, slider, toggle } from "./lobby-parts.js";

const MODES = {
  race: ["Race", "Points for every place, and the most points win the cup."],
  sudden: ["Sudden death", "One mistake and you trip back to the last flag in the text."],
  knockout: ["Knockout", "The slowest drop out after each race, until one is left."],
};

export default function typerace(act) {
  const save = (body) => act("settings", body);
  const lang = language(act);
  const mode = choice("Mode", Object.entries(MODES).map(([id, [name]]) => [id, name]), (value) => save({ mode: value }));
  const about = el("p", { className: "quiet" });
  const races = slider("Races", { min: 1, max: 10, text: String }, (n) => save({ races: n }));
  const grace = choice("Time after the first finish", [[0, "Same as the winner"], ...[10, 20, 30, 60, 120].map((n) => [n, `${n} s`])], (value) => save({ grace: Number(value) }));
  const kind = choice("Texts", [["mix", "Stories and facts"], ["stories", "Little stories"], ["facts", "Made-up facts"], ["words", "Random words"], ["twisters", "Tongue twisters"], ["numbers", "Numbers"]], (value) => save({ kind: value }));
  const length = choice("Length", [["short", "Short"], ["medium", "Medium"], ["long", "Long"]], (value) => save({ length: value }));
  const marks = toggle("Punctuation and capitals", (on) => save({ marks: on }), "Off is easier on phones");
  return {
    elements: [el("div", { className: "groups" },
      group("Races", mode.element, races.element, grace.element, about),
      group("Texts", lang.element, kind.element, length.element, marks.element,
        el("p", { className: "quiet" }, "Without umlauts on your keyboard, type ae, oe, ue and ss.")))],
    show(lobby, isHost, now) {
      lang.show(now, isHost);
      mode.show(lobby.mode, isHost);
      races.show(lobby.races, isHost);
      grace.show(lobby.grace, isHost);
      kind.show(lobby.kind, isHost);
      length.show(lobby.length, isHost);
      marks.show(lobby.marks, isHost);
      setText(about, MODES[lobby.mode][1]);
    },
  };
}
