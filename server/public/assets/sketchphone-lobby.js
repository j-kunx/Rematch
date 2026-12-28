import { choice, el, group, language, slider, toggle } from "./lobby-parts.js";

const seconds = (n) => (n < 60 ? `${n} s` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60} s` : `${n / 60} min`);

export default function sketchphone(act) {
  const save = (body) => act("settings", body);
  const lang = language(act);
  const write = slider("Time to write", { min: 15, max: 180, step: 5, text: seconds }, (n) => save({ writeSeconds: n }));
  const draw = slider("Time to draw", { min: 30, max: 300, step: 10, text: seconds }, (n) => save({ drawSeconds: n }));
  const pages = slider("Most pages in a book", { min: 3, max: 12, text: String }, (n) => save({ pages: n }));
  const mode = choice("Sentences", [["normal", "Stay visible"], ["memory", "Disappear"]], (value) => save({ mode: value }), "If they disappear, you draw from memory after 8 seconds");
  const anonymous = toggle("Hide names", (on) => save({ anonymous: on }), "Until a book was shown to the end");
  const autoplay = toggle("Turn pages by itself", (on) => save({ autoplay: on }), "Otherwise the host does it");
  return {
    elements: [
      el("div", { className: "groups" },
        group("Books", lang.element, write.element, draw.element, pages.element,
          el("p", { className: "quiet" }, "Everyone adds one page to each book. With fewer people the books are shorter.")),
        group("Drawing and album", mode.element, anonymous.element, autoplay.element)),
    ],
    show(lobby, isHost, now) {
      lang.show(now, isHost);
      write.show(lobby.writeSeconds, isHost);
      draw.show(lobby.drawSeconds, isHost);
      pages.show(lobby.pages, isHost);
      mode.show(lobby.mode, isHost);
      anonymous.show(lobby.anonymous, isHost);
      autoplay.show(lobby.autoplay, isHost);
    },
  };
}
