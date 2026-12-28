# Rematch

A private website for multiplayer browser games with friends. One shared password (or an invite link) lets people in; everything else is locked.

People meet in a room with a 4-letter code. The host picks a game, everyone moves into it together, and the room stays open in the background.

| Game | Path | Where it comes from |
| --- | --- | --- |
| Geo Bingo | `/geobingo/` | Modified copy of [GeoBingo.io](https://github.com/s0er3n/GeoBingo.io), in this repository |
| Scribble | `/scribble/` | Written for this site, with the rules of [skribbl.io](https://skribbl.io/) |
| Beat Guessr | `/beatguessr/` | Written for this site, everyone races to name the hit that is playing |
| Short Fuse | `/fuse/` | Written for this site, a word game with a bomb |
| Lügen | `/luegen/` | Written for this site, the card game in which everyone lies |
| Poker | `/poker/` | Written for this site, Texas hold'em for play chips |
| Word Hints | `/wordhints/` | Written for this site, two teams find their secret words through one-word hints, in English and German |
| Geo Duel | `/geoduel/` | Written for this site, a Street View duel between two teams, with the rules of [GeoGuessr](https://www.geoguessr.com/) |
| Mini Golf | `/golf/` | Written for this site, mini golf with trick shots and teams |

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

## What Google Maps costs

Geo Bingo and Geo Duel each load one map and one Street View per player and game, and again when a page is reloaded. Google gives 10,000 maps and 5,000 Street Views a month for free (December 2026), shared by both games. Geo Duel reuses them in every round.

## Add another game

Give the game a server part like `server/src/scribble`, and serve its page in `server/src/app.ts` behind `requireSession`. Add its id to `GAMES` in `server/src/rooms.ts`, connect it in `games` and the `start` action in `server/src/app.ts`, and add its name, cover and lobby in `server/public/assets` (`games.js`, `art.js`, `lobbies.js`). Rooms show games in a frame.

## Add a hole to Mini Golf

Holes are plain data in `server/src/golf/courses.ts`. `node scripts/golf-solve.mts both 60 "Hole name"` plays a hole by trial and error. It shows whether it can be finished, in how many strokes, and which shots go in at once.

## Change the dictionary

Short Fuse reads its words from `server/src/fuse/words`. To add words, put them into `EXTRA` in `scripts/fuse-words.mjs` and run it as described at its top.

## Change the songs in Beat Guessr

The songs are in `server/src/beatguessr/songs.ts`, one line each. `node scripts/beat-songs.mts` checks that all of them have a clip, and `node scripts/beat-songs.mts 80s` checks one list.

The clips are the 30-second previews that Deezer offers without an account, or Apple's where Deezer has none. The server fetches them during a game, so it needs access to the internet, and keeps them only until the next song.

## Change the words in Word Hints

Both lists are in `server/src/wordhints/words.ts`. The page itself is translated too, in `TEXT` at the top of `server/public/assets/wordhints-game.js`, and follows the language chosen in the lobby.

## License

[AGPL-3.0](LICENSE). If you run a modified version for others, you must offer them its source: point `SOURCE_URL` to your repository. See [NOTICE.md](NOTICE.md) for credits.
