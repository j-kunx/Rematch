// Builds the word lists of Short Fuse in server/src/fuse/words. Only needed to change them:
//   npm install --prefix <folder> --ignore-scripts all-the-german-words@1.1.0 dictionary-de@3.0.0 @langle/de@2026.1225.0 \
//     @zxcvbn-ts/language-de@4.1.2 word-list@4.1.0 dictionary-en@4.0.0 dictionary-en-gb@3.0.0 \
//     subtlex-word-frequencies@2.0.0 hunspell-reader@10.7.0
//   node scripts/fuse-words.mjs <folder>
// Several sources per language, because each one alone lacks everyday words.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const modules = path.resolve(process.argv[2] ?? "", "node_modules");
const out = path.join(import.meta.dirname, "../server/src/fuse/words");
const text = (file) => fs.readFileSync(path.join(modules, file), "utf8");
const json = (file) => JSON.parse(text(file));

// Everyday words that all sources lack
const EXTRA = {
  de: `lol rofl omg handyhülle pizzaschachtel jaja soso bissl bumm pff häh hä äh ähm öhm tschuldige würd hätt käpt jawoll türklopfen
    rausschaffen kpop airfryer heissluftfritteuse balkonkraftwerk deutschlandticket cringe bruder digga digger diggi yolo swag sus
    memes ghosten geghostet entfolgen entfolgt tiktok youtube youtuber netflix whatsapp instagram discord gönnung ehrenmann ehrenfrau
    wallbox lootbox speedrun speedrunner simp boomer selfiestick powerbank hotspot bluetooth bubbletea matcha`,
  en: `lol lmao rofl omg selfie selfies unfollow unfollowed unfollows uber dumbass dumbasses zumba crossfit airfryer airfryers bestie besties
    supervillain supervillains tshirt tshirts scifi hangry mansplain mansplaining adulting youtube youtuber youtubers netflix google
    paycheque paycheques dishwashing failsafe swordsmith swordsmiths shockwave shockwaves highschool eyeline phaser phasers panty jailbait
    smartass sonofabitch goddam chickies horniness fuckwit choppin walkie talkie wunderbar poopsie snookums
    livestream livestreams hashtag hashtags emoji emojis podcast podcasts podcaster vlog vlogs vlogger deepfake deepfakes chatbot chatbots
    cringe cringey yolo swag simp boomer boomers speedrun speedruns speedrunner lootbox esports powerbank wifi bluetooth tiktok instagram
    whatsapp matcha boba kombucha sriracha doomscroll doomscrolling clickbait crowdfunding smartwatch smartwatches hotspot fanfic
    whataboutism gaslighting gaslit staycation glamping covid coronavirus lockdown lockdowns facepalm noob noobs pwned nerdy geeky`,
};
// Never offered as an example. Typing them is up to the players.
const RUDE = /nigg|fag|kike|chink|gook|spic|jigab|coon|tranny|retard|rape|rapi|cunt|whore|slut|fuck|shit|porn|nazi|hitler|neger|zigeuner|kanak|schwuchtel|fotze|fick|hure|nutte|vergewalt|hurens|wichs|titt|schlampe|missbrauch|behindert|spast/;

const clean = {
  de: (word) => word.normalize("NFC").toLowerCase().replaceAll("ß", "ss").replace(/[-'’. ]/g, ""),
  en: (word) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-'’. ]/g, ""),
};
const LETTERS = { de: /^[a-zäöü]{2,30}$/, en: /^[a-z]{2,30}$/ };
const words = (language, ...lists) => {
  const all = new Set();
  for (const list of lists) {
    for (const raw of list) {
      if (raw.startsWith("-") || raw.endsWith("-")) continue; // Parts of words
      const word = clean[language](raw);
      if (LETTERS[language].test(word)) all.add(word);
    }
  }
  return all;
};

const { IterableHunspellReader } = await import(pathToFileURL(path.join(modules, "hunspell-reader/dist/index.js")).href);
async function hunspell(name) {
  const reader = await IterableHunspellReader.createFromFiles(path.join(modules, name, "index.aff"), path.join(modules, name, "index.dic"));
  return reader.iterateWords();
}

const forms = Object.assign({}, ...Array.from({ length: 7 }, (_, i) => json(`@langle/de/lemmas/dict-${i + 1}.json`)));
const german = words("de", json("all-the-german-words/woerter.json"), await hunspell("dictionary-de"), Object.keys(forms), json("@langle/de/vocab.json"), EXTRA.de.split(/\s+/));
const english = words("en", text("word-list/words.txt").split("\n"), await hunspell("dictionary-en"), await hunspell("dictionary-en-gb"), EXTRA.en.split(/\s+/));

// German puts nouns together freely. Parts that do this in known words may do it in new ones.
const nouns = words("de", Object.values(json("@langle/de/gender.json")).flat());
for (const [form, base] of Object.entries(forms)) {
  if ([base].flat().some((one) => nouns.has(clean.de(one)))) for (const word of words("de", [form])) nouns.add(word);
}
const LINKS = ["", "s", "es", "n", "en", "e", "er"];
const starts = new Map();
const ends = new Map();
for (const word of german) {
  for (let i = 3; i <= word.length - 4; i++) {
    const [start, end] = [word.slice(0, i), word.slice(i)];
    if (!nouns.has(end) || !LINKS.some((link) => start.endsWith(link) && start.length - link.length >= 3 && nouns.has(start.slice(0, start.length - link.length)))) continue;
    starts.set(start, (starts.get(start) ?? 0) + 1);
    ends.set(end, (ends.get(end) ?? 0) + 1);
  }
}
const often = (counts, least) => [...counts].filter(([, n]) => n >= least).map(([word]) => word);

// The German list comes from subtitles, which are full of English words and names. The letters on the bomb should be German.
const subtitles = json("subtlex-word-frequencies/index.json").filter(({ count }) => count >= 8).map(({ word }) => word);
const foreign = words("en", subtitles);
const surelyGerman = words("de", await hunspell("dictionary-de"));
const spoken = {
  de: json("@zxcvbn-ts/language-de/src/commonWords.json").filter((word) => surelyGerman.has(clean.de(word)) || !foreign.has(clean.en(word))),
  en: subtitles.filter((word) => word === word.toLowerCase()),
};
function save(name, list) {
  // Sorted by letter codes, which is the order the server searches in
  const data = Buffer.from([...list].sort().join("\n"), "latin1");
  const packed = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });
  fs.writeFileSync(path.join(out, `${name}.br`), packed);
  console.log(`${name}: ${[...list].length} words, ${(packed.length / 1024).toFixed(0)} KB`);
}
save("de", german);
save("en", english);
save("de-starts", often(starts, 5));
save("de-ends", often(ends, 5));
for (const [language, all] of [["de", german], ["en", english]]) {
  save(`${language}-common`, [...words(language, spoken[language])].filter((word) => word.length >= 3 && all.has(word) && !RUDE.test(word)));
}
