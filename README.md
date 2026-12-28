# Rematch

A private website for multiplayer browser games with friends. One shared password (or an invite link) lets people in; everything else is locked.

People meet in a room with a 4-letter code. The host picks a game, everyone moves into it together, and the room stays open in the background.

| Game | Path | Where it comes from |
| --- | --- | --- |
| GeoBingo | `/geobingo/` | Modified copy of [GeoBingo.io](https://github.com/s0er3n/GeoBingo.io), in this repository |
| Scribble | `/scribble/` | Written for this site, with the rules of [skribbl.io](https://skribbl.io/) |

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

`npm test` runs the tests, `npm run check` the type check. To work on the GeoBingo client with live reload, keep `npm start` running, sign in, and run `npm run dev -w games/geobingo` next to it.

## Put it on Render

1. In Render, choose New > Blueprint and pick this repository. It reads `render.yaml`.
2. Enter `SITE_PASSWORD` and `GOOGLE_MAPS_API_KEY` when asked. `BIGDATACLOUD_API_KEY` is optional and enables GeoBingo's region restriction.
3. In Google Cloud, limit the Maps key to your site's address and to the Maps JavaScript API and Maps Embed API, and set daily quotas. Signed-in players' browsers can see the key, so these limits are what protects it.

Free Render services sleep after 15 minutes without visitors and can take over a minute to wake up.

## How it is protected

- The server refuses to start without a password and a signing secret.
- Logins are signed, `HttpOnly` cookies that last 30 days. Changing `SITE_PASSWORD` signs everyone out and cancels all invites.
- Login attempts are limited per address. Invite links last 24 hours.
- Other websites cannot send requests or open game connections in a player's name.
- Every message to a game is validated, and only the host can use host actions.
- In Scribble, the word only goes to players who are allowed to know it.

## Add another game

Give the game a server part like `server/src/scribble`, and serve its page in `server/src/app.ts` behind `requireSession`. Add its id to `GAMES` in `server/src/rooms.ts`, connect it in `games` and the `start` action in `server/src/app.ts`, and add its name, cover and lobby in `server/public/assets` (`games.js`, `art.js`, `lobbies.js`). Rooms show games in a frame.

## License

[AGPL-3.0](LICENSE). If you run a modified version for others, you must offer them its source: point `SOURCE_URL` to your repository. See [NOTICE.md](NOTICE.md) for credits.
