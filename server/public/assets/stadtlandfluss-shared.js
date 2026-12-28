// What the pages and the server both need to know: the categories, and how answers are read.

/** The built-in categories in the order of the lobby: [English, German]. */
export const CLASSIC = {
  city: ["City", "Stadt"],
  country: ["Country", "Land"],
  river: ["River", "Fluss"],
  name: ["Name", "Name"],
  animal: ["Animal", "Tier"],
  job: ["Job", "Beruf"],
  food: ["Food", "Essen"],
  drink: ["Drink", "Getränk"],
  plant: ["Plant", "Pflanze"],
  brand: ["Brand", "Marke"],
  film: ["Film", "Film"],
  series: ["TV show", "Serie"],
  celebrity: ["Celebrity", "Promi"],
  character: ["Made-up character", "Erfundene Figur"],
  music: ["Band or singer", "Band oder Sänger"],
  song: ["Song", "Lied"],
  book: ["Book", "Buch"],
  game: ["Game", "Spiel"],
  sport: ["Sport", "Sportart"],
  hobby: ["Hobby", "Hobby"],
  clothes: ["Clothes", "Kleidung"],
  body: ["Body part", "Körperteil"],
  instrument: ["Instrument", "Instrument"],
  landmark: ["Landmark", "Sehenswürdigkeit"],
  kitchen: ["Things in the kitchen", "Dinge in der Küche"],
  bathroom: ["Things in the bathroom", "Dinge im Bad"],
};
export const FUNNY = {
  late: ["Reason for being late", "Grund für Verspätung"],
  breakup: ["Reason to break up", "Trennungsgrund"],
  death: ["Cause of death", "Todesursache"],
  fired: ["Reason to get fired", "Kündigungsgrund"],
  police: ["Reason to call the police", "Grund für einen Polizeieinsatz"],
  excuse: ["Excuse for no homework", "Ausrede für fehlende Hausaufgaben"],
  present: ["Terrible present", "Furchtbares Geschenk"],
  superpower: ["Useless superpower", "Nutzlose Superkraft"],
  swearword: ["Harmless insult", "Harmloses Schimpfwort"],
  petname: ["Pet name for your love", "Kosename"],
  topping: ["Does not belong on pizza", "Gehört nicht auf Pizza"],
  phobia: ["Strange thing to fear", "Seltsame Angst"],
  bed: ["Found under the bed", "Liegt unter dem Bett"],
  island: ["For a desert island", "Für die einsame Insel"],
  smell: ["Something that stinks", "Etwas, das stinkt"],
  sticky: ["Something sticky", "Etwas Klebriges"],
  party: ["Theme for a party", "Partymotto"],
  tattoo: ["Tattoo you will regret", "Tattoo, das man bereut"],
  yacht: ["Name for a yacht", "Name für eine Jacht"],
  secret: ["What spies hide", "Was Spione verstecken"],
  toilet: ["To do on the toilet", "Beschäftigung auf dem Klo"],
  million: ["First buy as a millionaire", "Erster Kauf als Millionär"],
};
export const CATEGORIES = { ...CLASSIC, ...FUNNY };

/** Categories someone typed in are stored with this in front. */
export const OWN = "own:";
export const nameOf = (id, language) => (id.startsWith(OWN) ? id.slice(OWN.length) : CATEGORIES[id][language === "de" ? 1 : 0]);

const ARTICLE = /^(?:the|an?|der|die|das|dem|den|des|eine?[nmrs]?)\s+(?=\S)/;
const SPECIAL = { ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", ı: "i" };
const UMLAUTS = { ä: "ae", ö: "oe", ü: "ue" };
/** Small letters and digits only. */
const plain = (text) =>
  text.toLowerCase().replace(/[ßæœøłđðþı]/g, (c) => SPECIAL[c]).normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
const tidy = (text) => text.normalize("NFC").toLowerCase().replace(/^[^\p{L}\p{N}]+/u, "").trim();

/** How an answer can be spelled, without its article: "Die Käse" is "kase" or "kaese". Answers that share a form are the same. */
export function forms(text) {
  const word = tidy(text).replace(ARTICLE, "");
  return [plain(word), plain(word.replace(/[äöü]/g, (c) => UMLAUTS[c]))];
}
/** With or without its article, "The Hague" is fine for both T and H. */
export const begins = (text, letter) =>
  [plain(tidy(text)), forms(text)[0]].some((word) => word[0] === letter.toLowerCase());
/** Good enough to press Stop with. */
export const plausible = (text, letter) => begins(text, letter) && plain(text).length > 1;
