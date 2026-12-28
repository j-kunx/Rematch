import type { Language } from "../geobingo/words.ts";
import type { Avatar } from "../session.ts";

// What the server and server/public/assets/sketchphone-game.js say to each other.
// Client to server. Everything about a page names its step, so that nothing late ends up on the next page:
// text(step, text), idea(step), draw(step, ops), undo(step), done(step, isDone),
// like(book, page, isLiked), next(book, pagesShown)

/**
 * One thing somebody drew on the 800 by 600 page, and what one undo takes back.
 * [0, color, size, x, y, x, y, ...] line, [2, color, x, y] fill, [3] clear.
 * Numbers are whole. color is 0 to 25, size is 4 to 40.
 */
export type Stroke = number[];
/** What a page sends while drawing: a Stroke, or [1, x, y, ...] to make the last line longer, or [4] to start over without undo. */
export type Op = number[];

/** write: everyone begins a book. draw and describe take turns after that. album: the books are shown. end: the favourites. */
export type Phase = "write" | "draw" | "describe" | "album" | "end";

export type PlayerView = {
  id: string; name: string; avatar: Avatar; online: boolean;
  /** False for people who came after the start. They watch until the album. */
  plays: boolean;
  done: boolean;
};

/** "state" event, made for each player. Sent on connecting and whenever something in it changes. */
export type State = {
  you: string;
  host: string;
  language: Language;
  phase: Phase;
  /** From 0. Every book gets one page in each step. */
  step: number;
  steps: number;
  /** When the step ends, and the time now, both by the server's clock. */
  endsAt: number;
  now: number;
  players: PlayerView[];
  /** write, draw and describe: what this player does. Missing for those who watch. */
  task?: {
    done: boolean;
    /** write and describe: what they wrote so far. */
    text: string;
    /** An idea for those who begin something new. It is taken if they write nothing. */
    suggestion?: string;
    /** draw: the sentence. Missing if it was hidden again. */
    sentence?: string;
    /** draw with memory: when the sentence disappears. */
    hidesAt?: number;
    /** The page before this one is empty, so they are free to do anything. */
    free: boolean;
  };
  album?: {
    book: number;
    books: number;
    /** How many pages of this book are open, and how many it has. */
    shown: number;
    pages: number;
    /** Name of who began the book. Missing as long as names are hidden. */
    owner?: string;
    /** For each open page. */
    likes: number[];
    liked: boolean[];
  };
};

/** A page as the album shows it. */
export type PageView = {
  kind: "text" | "drawing";
  empty: boolean;
  text?: string;
  strokes?: Stroke[];
  /** Missing as long as names are hidden. */
  author?: { name: string; avatar: Avatar };
  mine: boolean;
};

// "canvas" event: { step, strokes }, your own drawing so far, on connecting.
// "source" event: { step, strokes }, the drawing you have to describe.
// "book" event: { book, pages: PageView[] }, all open pages of the shown book,
//   on connecting, when a book begins and when its names appear.
// "page" event: { book, index, page: PageView }, one more page.
// "best" event: { drawing?: Best, sentence?: Best }, the most liked pages, when the album is over.
export type Best = PageView & { likes: number };
