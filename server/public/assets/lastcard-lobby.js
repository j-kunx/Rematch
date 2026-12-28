import { choice, el, group, setText, slider, toggle } from "./lobby-parts.js";

const STACKING = {
  same: ["Same kind", "+2 on +2 and +4 on +4. The last one draws it all"],
  mixed: ["Either kind", "+2 and +4 go on each other. The last one draws it all"],
  none: ["No", "The next player draws at once and loses the turn"],
};
const DRAWING = {
  one: ["Draw one", "Then the turn ends, even if the card would fit"],
  play: ["Draw and play", "If it fits, it can be played at once"],
  until: ["Draw until it fits", "And play it at once, if you like"],
};
const ENDINGS = {
  places: ["Play for places", "It goes on until only one player has cards"],
  round: ["One round", "The first one without cards wins"],
  rounds: ["Several rounds", "The winner gets points for everyone else's cards"],
  points: ["First to points", "The winner gets points for everyone else's cards"],
};

export default function lastcard(act) {
  const save = (body) => act("settings", body);
  /** A choice that explains what is chosen. */
  const explained = (label, options, key) => {
    const setting = choice(label, Object.entries(options).map(([id, [name]]) => [id, name]), (value) => save({ [key]: value }), " ");
    const hint = setting.element.querySelector("small");
    return {
      element: setting.element,
      show(now, isHost) {
        setting.show(now, isHost);
        setText(hint, options[now][1]);
      },
    };
  };
  const settings = {
    ending: explained("How it ends", ENDINGS, "ending"),
    rounds: slider("Rounds", { min: 2, max: 10, text: String }, (n) => save({ rounds: n })),
    target: slider("Points to win", { min: 100, max: 1000, step: 50, text: String }, (n) => save({ target: n })),
    cards: slider("Cards at the start", { min: 3, max: 10, text: String }, (n) => save({ cards: n })),
    seconds: slider("Time for each turn", { min: 5, max: 60, step: 5, text: (n) => `${n} s` }, (n) => save({ seconds: n })),
    stacking: explained("Answer +2 and +4", STACKING, "stacking"),
    drawing: explained("No card to play", DRAWING, "drawing"),
    call: toggle('Say "Last card!"', (on) => save({ call: on }), "Forget it and get caught, and you draw 2"),
    jump: toggle("Jump in", (on) => save({ jump: on }), "Play exactly the same card out of turn"),
    swap: toggle("7 swaps, 0 passes on", (on) => save({ swap: on }), "Swap hands with someone, or pass all hands along"),
    challenge: toggle("Challenge a +4", (on) => save({ challenge: on }), "A bluffer had the colour and draws the cards. If you are wrong, you draw 2 more"),
  };
  const { ending, rounds, target, cards, seconds, stacking, drawing, call, jump, swap, challenge } = settings;
  const elements = (...list) => list.map((one) => one.element);
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", ...elements(ending, rounds, target, cards, seconds),
          el("p", { className: "quiet" }, "For 2 to 10 players. With more, the rest watches.")),
        group("Rules", ...elements(stacking, drawing, call, jump, swap, challenge))),
    ],
    show(lobby, isHost) {
      for (const [key, setting] of Object.entries(settings)) setting.show(lobby[key], isHost);
      rounds.element.hidden = lobby.ending !== "rounds";
      target.element.hidden = lobby.ending !== "points";
    },
  };
}
