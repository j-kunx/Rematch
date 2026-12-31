import { compare, shortTitle, simplify, spellings, type Verdict } from "../beatguess/answers.ts";
import { KINDS, TITLES, type Title } from "./titles.ts";

const namesOf = ({ title, aliases }: Pick<Title, "title" | "aliases">) => [title, shortTitle(title), ...aliases];
/** All names in the lists, spelled in every way. */
const KNOWN = new Set(KINDS.flatMap((kind) => TITLES[kind]).flatMap(namesOf).flatMap(spellings));

const LEAD_IN = /^(?:(?:i think|maybe|is it|it is|its|this is|thats|that is|ich glaube|vielleicht|ist das|das ist) )+(?=.)/;

/** What a guess is worth. Other parts of a series do not count, but the player learns that they are close. */
export function judge(text: string, wanted: Pick<Title, "title" | "aliases">): Verdict {
  const answers = namesOf(wanted);
  const exact = new Set(answers.flatMap(spellings));
  const verdicts = [text, simplify(text).replace(LEAD_IN, "")].map((guess) => {
    const verdict = compare(guess, answers);
    const ways = spellings(guess);
    // "Alien" is not "Aliens" with a typo, but another film.
    return verdict === "right" && !ways.some((way) => exact.has(way)) && ways.some((way) => KNOWN.has(way)) ? "close" : verdict;
  });
  if (verdicts.includes("right")) return "right";
  if (verdicts.includes("close")) return "close";
  // "Lord of the Rings" for one of its parts, "Toy Story 2" for "Toy Story"
  const plain = (one: string) => simplify(one).replace(/^(the|der|die|das) (?=.)/, "");
  const mine = plain(text);
  const near = answers.map(plain).some((answer) =>
    (mine.length >= 5 && answer.startsWith(`${mine} `)) || (answer.length >= 4 && mine.startsWith(`${answer} `)));
  return near ? "close" : "wrong";
}
