# Rematch

A private website for multiplayer browser games with friends. One shared password (or an invite link) lets people in; everything else is locked.

People meet in a room with a 4-letter code. The host picks a game, guests can propose one, everyone moves into it together, and the room stays open in the background.

| Game | Path | Where it comes from |
| --- | --- | --- |
| Geo Bingo | `/geobingo/` | Modified copy of [GeoBingo.io](https://github.com/s0er3n/GeoBingo.io), in this repository |
| Scribble | `/scribble/` | Written for this site, with the rules of [skribbl.io](https://skribbl.io/) |
| Beat Guess | `/beatguess/` | Written for this site, everyone races to name the hit that is playing |
| Poster Guess | `/posterguess/` | Written for this site, everyone races to name the movie, series or anime on a blurred poster |
| Crosswired | `/crosswired/` | Written for this site, a blind, a deaf and a mute player defuse a bomb together, as in BOMBANANA! |
| Short Fuse | `/fuse/` | Written for this site, a word game with a bomb |
| Lügen | `/luegen/` | Written for this site, the card game in which everyone lies |
| Poker | `/poker/` | Written for this site, Texas hold'em for play chips |
| Word Hints | `/wordhints/` | Written for this site, two teams find their secret words through one-word hints, in English and German |
| Geo Duel | `/geoduel/` | Written for this site, a Street View duel between two teams, with the rules of [GeoGuessr](https://www.geoguessr.com/) |
| Mini Golf | `/golf/` | Written for this site, mini golf with trick shots and teams |
| Curves | `/curves/` | Written for this site, hungry snakes that grow and cut each other off, with computer snakes and teams, as in slither.io |
| Blast | `/blast/` | Written for this site, bombs in a maze, as in Bomberman |
| Tanks | `/tanks/` | Written for this site, artillery on hills that can be blown apart |
| Sketch Phone | `/sketchphone/` | Written for this site, sentences and drawings passed around, as in Gartic Phone |
| Punchline | `/punchline/` | Written for this site, the funnier answer wins the vote, as in Quiplash, in English and German |
| Imposter | `/imposter/` | Written for this site, one player does not know the word, in English and German |
| Last Card | `/lastcard/` | Written for this site, match the colour or the number, with house rules |
| Stadt Land Fluss | `/stadtlandfluss/` | Written for this site, the classic with one letter and several categories, in English and German |
| Cloudstead | `/cloudstead/` | Written for this site, settling, trading and building on a board of fields, with its own maps, storm and charms |
| Turf | `/turf/` | Written for this site, take land by drawing loops, alone or in teams, as in Paper.io |
| Type Race | `/typerace/` | Written for this site, a typing race for a cup, in English and German |

No database: rooms and scores live in memory and are gone after a restart.

## Run it locally

You need Node 24 or newer.

1. Copy `.env.example` to `.env` and fill in `SITE_PASSWORD` and `SESSION_SECRET`.
2. Install and build:

   ```
   npm install
   npm run build
   ```

3. Start it with `npm start` and open http://localhost:3000.

`npm test` runs the tests, `npm run check` the type check. To work on the Geo Bingo client with live reload, keep `npm start` running, sign in, and run `npm run dev -w games/geobingo` next to it.

## Put it on Render

1. In Render, choose New > Blueprint and pick this repository. It reads `render.yaml`.
2. Enter `SITE_PASSWORD` and `GOOGLE_MAPS_API_KEY` when asked. `BIGDATACLOUD_API_KEY` is optional and enables Geo Bingo's region restriction.
3. In Google Cloud, limit the Maps key to your site's address and to the Maps JavaScript API and Maps Embed API, and set daily quotas. Signed-in players' browsers can see the key, so these limits are what protects it.

Free Render services sleep after 15 minutes without visitors and can take over a minute to wake up.

## How it is protected

- The server refuses to start without a password and a signing secret.
- Logins are signed, `HttpOnly` cookies that last 30 days. Changing `SITE_PASSWORD` signs everyone out and cancels all invites.
- Login attempts are limited per address. Invite links last 24 hours.
- Other websites cannot send requests or open game connections in a player's name.
- Every message to a game is validated, and only the host can use host actions.
- In Scribble, the word only goes to players who are allowed to know it.
- Voice chat in Crosswired goes through the server over the same encrypted connection as the game. There is no WebRTC, so players never connect to each other and never learn each other's IP address. The server decides who may hear whom, and neither stores nor logs any speech. It could listen in theory, because it is not encrypted from player to player.
- Only the room page and Crosswired may ask for the microphone. It opens after a click and closes with the page.

## What Google Maps costs

Geo Bingo and Geo Duel each load one map and one Street View per player and game, and again when a page is reloaded. Google gives 10,000 maps and 5,000 Street Views a month for free (December 2026), shared by both games. Geo Duel reuses them in every round.

## Add another game

The newer games all connect through `server/src/module.ts`, which takes care of sockets, sign-in, starting, stopping and games won. `server/src/curves` is an example. For a game with the id `mygame`:

1. Write `server/src/mygame/index.ts`, which exports a `GameModule`, and add it to `server/src/modules.ts`.
2. Add its page `server/public/mygame.html`, and its lobby settings in `server/public/assets/mygame-lobby.js`.
3. Add its name, picture and lobby in `games.js`, `scenes.js` and `lobbies.js` in `server/public/assets`. [docs/art-direction.md](docs/art-direction.md) says how to draw the picture.

Rooms show games in a frame. The older games are connected one by one in `server/src/app.ts`.

## Add a hole to Mini Golf

Holes are plain data in `server/src/golf/courses.ts`. `node scripts/golf-solve.mts all 60 "Hole name"` plays a hole by trial and error. It shows whether it can be finished, in how many strokes, and which shots go in at once.

## Positions on the board of Cloudstead

`server/public/assets/cloudstead-geometry.js` is the only place that decides where hexes, vertices, edges and harbours are. The server and the page both use it. In the game, F2 shows all ids and checks that everything is where it belongs.

## Change the dictionary

Short Fuse reads its words from `server/src/fuse/words`. To add words, put them into `EXTRA` in `scripts/fuse-words.mjs` and run it as described at its top.

## Change the songs in Beat Guess

The songs are in `server/src/beatguess/songs.ts`, one line each with its genre. `node scripts/beat-songs.mts` checks that all of them have a clip, and `node scripts/beat-songs.mts 80s` checks one list.

The clips are the 30-second previews that Deezer offers without an account, or Apple's where Deezer has none. The server fetches them during a game, so it needs access to the internet, and keeps them only until the next song.

## Change the titles in Poster Guess

The titles are in `server/src/posterguess/titles.ts`, one line each with year, genre and the other names that count. `node scripts/posters.mts` checks that all of them have a poster, and `node scripts/posters.mts anime` checks one list.

The posters come from Wikipedia, TVmaze and AniList, none of which needs an account. The server fetches them during a game and blurs them itself with [sharp](https://sharp.pixelplumbing.com/), so nobody can find the clear picture in their browser.

## Change the words in Word Hints

Both lists are in `server/src/wordhints/words.ts`. The page itself is translated too, in `TEXT` at the top of `server/public/assets/wordhints-game.js`, and follows the language chosen in the lobby.

## License

[AGPL-3.0](LICENSE). If you run a modified version for others, you must offer them its source: point `SOURCE_URL` to your repository. See [NOTICE.md](NOTICE.md) for credits.
