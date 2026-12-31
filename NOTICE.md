# Credits and changes

## Geo Bingo

`games/geobingo` and `server/src/geobingo` are based on [GeoBingo.io](https://github.com/s0er3n/GeoBingo.io) by Sören Michaels and contributors, licensed under AGPL-3.0. They were taken from a private modified copy by j-kunx.

Changed in December 2026:

- Rewrote the server: validated messages, no Supabase, players identified by the site login, built-in word list in English and German.
- Removed accounts through Twitch, chat voting, donations, badges, emotes, and the "Against Humanity" and matchmaking modes.
- Moved the client to Svelte 5 and to the `/geobingo/` path, and to OpenStreetMap for the small maps.
- Redesigned the client to match this site, with the players' characters, and removed Tailwind and daisyUI.

## Scribble

Written for this project. It follows the rules of [skribbl.io](https://skribbl.io/), but shares no code, words or pictures with it.

## Beat Guess

Written for this project. It contains no music, only a list of artists and titles. During a game the server fetches 30-second previews and covers from [Deezer](https://www.deezer.com/) or [Apple](https://music.apple.com/). They belong to their owners.

## Poster Guess

Written for this project. It contains no posters, only a list of titles. During a game the server fetches the posters of movies from [Wikipedia](https://en.wikipedia.org/), of series from [TVmaze](https://www.tvmaze.com/) (CC BY-SA) and of anime from [AniList](https://anilist.co/). They belong to their owners.

## Lügen

Written for this project, with its own cards and code. The rules are those of the traditional card game, also known as Cheat.

## Poker

Written for this project, with its own table, chips and code, and the cards of Lügen. The rules are those of no-limit Texas hold'em.

## Word Hints

Written for this project. Its rules are those of the word hint games played with a grid of 25 words, such as Codenames. The words, pictures and code are its own.

## Short Fuse

Written for this project. The word lists in `server/src/fuse/words` are put together by `scripts/fuse-words.mjs` from:

- [all-the-german-words](https://github.com/creativecouple/all-the-german-words) (MIT), from Wiktionary and the Letterpress word list
- [igerman98](https://www.j3e.de/ispell/igerman98/) by Björn Jacke (GPL-2.0 or GPL-3.0), through `dictionary-de`
- `@langle/de` (CC BY-SA 4.0), from the contributors to [Wiktionary](https://en.wiktionary.org/)
- [word-list](https://github.com/sindresorhus/word-list) (MIT)
- The English Hunspell dictionaries from [SCOWL](http://wordlist.aspell.net/) (MIT and BSD), through `dictionary-en` and `dictionary-en-gb`
- Common words from `subtlex-word-frequencies` (ISC) and `@zxcvbn-ts/language-de` (MIT)

## Geo Duel

Written for this project. It follows the rules of the team duels in [GeoGuessr](https://www.geoguessr.com/), but shares no code, pictures or sounds with it. [world-atlas](https://github.com/topojson/world-atlas) and [country-coder](https://github.com/rapideditor/country-coder) decide where rounds can take place.

## Mini Golf

Written for this project, with its own holes, drawings and rules. How the ball rolls and bounces is tuned to feel like [Golf With Your Friends](https://en.wikipedia.org/wiki/Golf_With_Your_Friends), but it shares no code, models, courses or sounds with it. It is drawn with [three.js](https://threejs.org/) (MIT).

## Curves, Blast, Tanks, Sketch Phone, Punchline, Imposter, Last Card, Stadt Land Fluss, Type Race and Turf

Written for this project, with their own code, drawings, words and texts. Their rules follow well-known games: slither.io, Bomberman, ShellShock Live, Gartic Phone, Quiplash, Undercover, UNO, Stadt Land Fluss, TypeRacer and Paper.io. They share nothing else with them and are not connected to their makers.

## Crosswired

Written for this project, with its own name, drawings, puzzles, texts and code. A blind, a deaf and a mute player who defuse a bomb together are the idea of [BOMBANANA!](https://store.steampowered.com/app/4656000/BOMBANANA/), and so are the first-person view, the case on the table and the outlines that the blind player sees. It is not connected to its makers and contains none of their artwork, sounds, texts or code.

## Cloudstead

Written for this project, with its own name, drawings, texts, maps and code. It belongs to the family of board games in which players settle a land of hexagons and trade goods, such as Catan, but it is not connected to them or their makers, and contains none of their artwork or texts.

## Fonts

Bagel Fat One and Schibsted Grotesk are under the SIL Open Font License 1.1 and are installed through their `@fontsource` packages.

## Map data

The map for excluded countries comes from [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth, public domain). [country-coder](https://github.com/rapideditor/country-coder) (ISC) finds the country of a photo.

Small maps use tiles and data from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
