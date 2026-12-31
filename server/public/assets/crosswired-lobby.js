import { choice, el, group, slider, teamPicker } from "./lobby-parts.js";

const ROLES = ["Blind", "Deaf", "Mute"];
const NOTES = [
  "Handles the bomb, but cannot see it.",
  "Sees the bomb, but cannot hear anyone.",
  "Has the manual, but cannot talk.",
];

export default function crosswired(act) {
  const save = (body) => act("settings", body);
  const picker = teamPicker(act, ROLES, { word: "role", notes: NOTES });
  const mix = el("button", { type: "button", className: "link" }, "Shuffle roles");
  mix.addEventListener("click", () => act("shuffle"));
  const bombs = slider("Bombs", { min: 1, max: 5, text: String }, (n) => save({ bombs: n }));
  const pace = choice("Time", [["relaxed", "Relaxed"], ["normal", "Normal"], ["tight", "Tight"]], (value) => save({ pace: value }));
  const voice = choice("Voice chat", [["game", "In the game"], ["call", "Your own call"]], (value) => save({ voice: value }));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Roles", picker.element, mix,
          el("p", { className: "quiet" }, "Every role needs one or two people.")),
        group("Game", bombs.element, pace.element, voice.element,
          el("p", { className: "quiet" }, "Each bomb has more parts than the one before. Voice chat in the game turns voices off by itself for Deaf and Mute. In a call of your own, for example on Discord, everyone has to do that themselves."))),
    ],
    show(lobby, isHost, _language, room) {
      picker.show(ROLES.length, lobby.picks ?? {}, isHost, room);
      mix.hidden = !isHost;
      bombs.show(lobby.bombs, isHost);
      pace.show(lobby.pace, isHost);
      voice.show(lobby.voice, isHost);
    },
  };
}
