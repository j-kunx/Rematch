import { choice, el, group, language, PLAIN_TEXT, setText, slider, toggle } from "./lobby-parts.js";

/** About how long a game takes. People are usually faster than the clock. */
function minutes({ answerSeconds, voteSeconds, rounds }, players) {
  const two = players <= 10;
  const duels = two ? players : Math.ceil(players / 2);
  const round = 13 + answerSeconds * (two ? 2 : 1) * 0.8 + duels * (11 + voteSeconds * 0.7);
  const last = 30 + answerSeconds * 0.8 + voteSeconds * 1.4 + players;
  return Math.max(1, Math.round((round * rounds + last) / 60));
}

export default function punchline(act) {
  const save = (body) => act("settings", body);
  const answer = choice("Time for each answer", [20, 30, 45, 60, 75, 90, 120].map((n) => [n, `${n} s`]), (value) => save({ answerSeconds: Number(value) }));
  const vote = choice("Time to vote", [10, 15, 20, 30, 45].map((n) => [n, `${n} s`]), (value) => save({ voteSeconds: Number(value) }));
  const rounds = slider("Rounds", { min: 1, max: 3, text: (n) => `${n} and the last one` }, (n) => save({ rounds: n }));
  const lang = language(act);
  const time = el("p", { className: "quiet" });

  const own = el("textarea", { rows: 5, maxLength: 20000, placeholder: "The worst thing about Ben's car\nBen was late again because of ___", attrs: { ...PLAIN_TEXT, "aria-label": "Your own prompts" } });
  const count = el("p", { className: "quiet" });
  const only = toggle("Only my own prompts", (on) => save({ ownPromptsOnly: on }), " ");
  const onlyHint = only.element.querySelector("small");
  let saved = "";
  own.addEventListener("change", async () => {
    if (await save({ ownPrompts: own.value })) own.value = saved;
  });
  return {
    elements: [
      el("div", { className: "groups" },
        group("Game", answer.element, vote.element, rounds.element, lang.element, time),
        group("Your own prompts", own, count, only.element)),
    ],
    show(lobby, isHost, now, { members }) {
      answer.show(lobby.answerSeconds, isHost);
      vote.show(lobby.voteSeconds, isHost);
      rounds.show(lobby.rounds, isHost);
      lang.show(now, isHost);
      only.show(lobby.ownPromptsOnly, isHost);

      const players = Math.max(3, members.length);
      const need = (players > 10 ? Math.ceil(players / 2) : players) * lobby.rounds + 1;
      setText(time, `About ${minutes(lobby, players)} minutes with ${players} players. Everyone gets two prompts per round. With more than 10 players it is one, so that a game does not take much longer than 15 minutes.`);
      setText(onlyHint, `Needs ${need} with ${players} players. Otherwise about half are yours`);

      own.hidden = !isHost;
      saved = lobby.ownPrompts ?? "";
      if (document.activeElement !== own && own.value !== saved) own.value = saved;
      const n = lobby.ownPromptCount;
      setText(count, n ? `${n} own ${n === 1 ? "prompt" : "prompts"}` : isHost ? "One per line, with ___ for a blank. Only you see them." : "None added");
      only.element.hidden = !n;
    },
  };
}
