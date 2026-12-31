import { choice, el, group, slider, toggle } from "./lobby-parts.js";

const KINDS = { movies: "Movies", animated: "Animated movies", series: "Series", cartoons: "Cartoon series", anime: "Anime" };
const GENRES = {
  action: "Action and adventure", comedy: "Comedy", drama: "Drama and romance", crime: "Crime and thriller", horror: "Horror", scifi: "Sci-fi and fantasy",
};
const ERAS = { older: "Before 1990", "90s": "90s", "2000s": "2000s", "2010s": "2010s", "2020s": "2020s" };

export default function posterguess(act) {
  const save = (body) => act("settings", body);
  /** One switch for each name. `key` is the setting that lists those that are on. */
  const switches = (key, names) => {
    let chosen = [];
    const all = Object.entries(names).map(([id, name]) =>
      [id, toggle(name, (on) => save({ [key]: on ? [...chosen, id] : chosen.filter((one) => one !== id) }))]);
    return {
      elements: all.map(([, setting]) => setting.element),
      show(now, isHost) {
        chosen = now;
        for (const [id, setting] of all) setting.show(now.includes(id), isHost);
      },
    };
  };
  const kinds = switches("kinds", KINDS);
  const genres = switches("genres", GENRES);
  const eras = switches("eras", ERAS);
  const posters = slider("Posters", { min: 5, max: 30, text: String }, (n) => save({ posters: n }));
  const seconds = choice("Time to guess", [15, 20, 30, 40, 50, 60, 90].map((n) => [n, `${n} s`]), (value) => save({ seconds: Number(value) }), "The blur is gone at the end");
  const lengths = toggle("Show how long the title is", (on) => save({ lengths: on }), "Off is harder, and there are no hints");
  const hints = slider("Hints", { min: 0, max: 5, text: String }, (n) => save({ hints: n }));
  return {
    elements: [
      el("div", { className: "groups" },
        group("Categories", ...kinds.elements),
        group("Genres", ...genres.elements),
        group("From", ...eras.elements),
        group("Round", posters.element, seconds.element, lengths.element, hints.element,
          el("p", { className: "quiet" }, "German and Japanese titles count as well."))),
    ],
    show(lobby, isHost) {
      kinds.show(lobby.kinds, isHost);
      genres.show(lobby.genres, isHost);
      eras.show(lobby.eras, isHost);
      posters.show(lobby.posters, isHost);
      seconds.show(lobby.seconds, isHost);
      lengths.show(lobby.lengths, isHost);
      hints.show(lobby.hints, isHost);
      hints.element.hidden = !lobby.lengths;
    },
  };
}
