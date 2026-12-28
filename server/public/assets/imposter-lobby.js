import { choice, el, group, language, PLAIN_TEXT, setText, slider, toggle } from "./lobby-parts.js";

const MODES = {
  clueless: ["Clueless", "The imposter knows it, but gets no word"],
  undercover: ["Undercover", "The imposter gets a similar word, and nobody is told that theirs is different"],
};
const CATEGORIES = {
  food: "Food", drinks: "Drinks", animals: "Animals", home: "At home", clothes: "Clothes", places: "Places", jobs: "Jobs", sport: "Sport",
  screen: "Films, series, games", people: "People and characters", brands: "Brands and apps", nature: "Nature", travel: "On the road", music: "Music", life: "Parties and everyday life",
};

export default function imposter(act) {
  const save = (body) => act("settings", body);
  const mode = choice("Mode", Object.entries(MODES).map(([id, [name]]) => [id, name]), (value) => save({ mode: value }), " ");
  const modeHint = mode.element.querySelector("small");
  const category = toggle("Imposters see the category", (on) => save({ category: on }));
  const imposters = choice("Imposters", [[0, "Automatic"], [1, "1"], [2, "2"]], (value) => save({ imposters: Number(value) }), "Automatic: 2 from 7 players, 3 from 13");
  const rounds = slider("Rounds", { min: 1, max: 10, text: String }, (n) => save({ rounds: n }));
  const lang = language(act);

  const aloud = toggle("We talk out loud", (on) => save({ aloud: on }), "Say your hints on a call or in the same room. Nobody types them");
  const hintRounds = slider("Hints from everyone", { min: 1, max: 4, text: String }, (n) => save({ hintRounds: n }));
  const hintWords = slider("Most words in a hint", { min: 1, max: 4, text: String }, (n) => save({ hintWords: n }));
  const hintSeconds = slider("Time for each hint", { min: 15, max: 120, step: 5, text: (n) => `${n} s` }, (n) => save({ hintSeconds: n }));
  const talkSeconds = slider("Time to talk", { min: 30, max: 300, step: 10, text: (n) => `${n} s` }, (n) => save({ talkSeconds: n }));

  let chosen = [];
  const categories = Object.entries(CATEGORIES).map(([id, name]) =>
    [id, toggle(name, (on) => save({ categories: on ? [...chosen, id] : chosen.filter((other) => other !== id) }))]);

  const own = el("textarea", { rows: 5, maxLength: 20000, placeholder: "Uncle Bob\nKebab / Gyros", attrs: { ...PLAIN_TEXT, "aria-label": "Your own words" } });
  const count = el("p", { className: "quiet" });
  const only = toggle("Only my own words", (on) => save({ ownWordsOnly: on }), "Otherwise about every second round has one");
  let saved = "";
  own.addEventListener("change", async () => {
    if (await save({ ownWords: own.value })) own.value = saved;
  });

  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", mode.element, category.element, imposters.element, rounds.element, lang.element),
        group("Hints", aloud.element, hintRounds.element, hintWords.element, hintSeconds.element, talkSeconds.element)),
      group("Words about", ...categories.map(([, setting]) => setting.element)),
      group("Your own words", own, count, only.element),
    ],
    show(lobby, isHost, now) {
      mode.show(lobby.mode, isHost);
      setText(modeHint, MODES[lobby.mode][1]);
      category.show(lobby.category, isHost);
      category.element.hidden = lobby.mode !== "clueless";
      imposters.show(lobby.imposters, isHost);
      rounds.show(lobby.rounds, isHost);
      lang.show(now, isHost);
      aloud.show(lobby.aloud, isHost);
      hintRounds.show(lobby.hintRounds, isHost);
      hintWords.show(lobby.hintWords, isHost);
      hintWords.element.hidden = lobby.aloud;
      hintSeconds.show(lobby.hintSeconds, isHost);
      talkSeconds.show(lobby.talkSeconds, isHost);
      chosen = lobby.categories;
      for (const [id, setting] of categories) setting.show(chosen.includes(id), isHost);
      only.show(lobby.ownWordsOnly, isHost);
      own.hidden = !isHost;
      saved = lobby.ownWords ?? "";
      if (document.activeElement !== own && own.value !== saved) own.value = saved;
      const { ownWordCount: n, ownPairCount: pairs } = lobby;
      const parts = [n ? `${n} own ${n === 1 ? "word" : "words"}, ${pairs} with a similar one.` : isHost ? "" : "None added"];
      if (isHost) parts.push("One per line. Put a similar word after a slash: Undercover needs it.", "Only you see them, so you will know what may come up.");
      setText(count, parts.filter(Boolean).join(" "));
      only.element.hidden = !n;
    },
  };
}
