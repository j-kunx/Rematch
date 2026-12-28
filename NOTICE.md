# Credits and changes

## GeoBingo

`games/geobingo` and `server/src/geobingo` are based on [GeoBingo.io](https://github.com/s0er3n/GeoBingo.io) by Sören Michaels and contributors, licensed under AGPL-3.0. They were taken from a private modified copy by j-kunx.

Changed in December 2026:

- Rewrote the server: validated messages, no Supabase, players identified by the site login, built-in word list in English and German.
- Removed accounts through Twitch, chat voting, donations, badges, emotes, and the "Against Humanity" and matchmaking modes.
- Moved the client to Svelte 5 and to the `/geobingo/` path, and to OpenStreetMap for the small maps.

## Scribble.rs

[Scribble.rs](https://github.com/scribble-rs/scribble.rs), Copyright (c) 2019 scribble-rs, BSD 3-Clause License. It is not part of this repository; `scripts/fetch-scribble.ts` downloads the official release and it runs as a separate program.

## Fonts

Bagel Fat One, Caveat Brush and Schibsted Grotesk are under the SIL Open Font License 1.1 and are installed through their `@fontsource` packages.

## Map data

Small maps use tiles and data from [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
