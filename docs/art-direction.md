# Art direction

Rematch looks like key art: one wide-awake mascot, one oversized prop, one strong colour per game. The pages around it stay quiet charcoal, and red belongs to Rematch itself.

## Rules for every picture

1. **One focal point.** A face or an object fills a good half of the frame. Everything else supports it and may be cut off by the edge.
2. **Awake faces.** Eyes are wide open and look at the thing that matters. Brows and mouth say one clear feeling: fierce, worried, cocky, laughing. No half-closed or sleepy eyes.
3. **Flat shapes, hard edges.** Every body has a main colour, one hard shadow side and a thin warm rim light on the other side. No outlines around bodies, no blur, no texture, no soft gradients.
4. **Two-shape backgrounds.** The game's ground colour and one lighter shape: rays, a circle, a hill, a split. No detail that competes with the focal point.
5. **Shadows keep their colour.** Darken with the game's own deep tone, never with grey or a transparent black film.
6. **Never use a filter** or an overlay across many pictures to make them match. They match because they are drawn from the same parts.

## Colours

| Use | Colour |
|---|---|
| Rematch red: brand, main button, current choice | `#d23a22` in the pages, `#f0452a` in pictures (`RED`) |
| Page, panel, raised, sunken | `#1f2024`, `#2b2c32`, `#3a3c44`, `#18191c` |
| Text, quiet text | `#f5f2ec`, `#b7b8bf` |
| White in pictures | `BONE` `#fff8ec`, shaded `BONE_DARK` `#d9cfbe` |
| Black in pictures | `COAL` `#1f1f26`, lit `COAL_LIGHT` `#50525f` |
| Metal, gold | `STEEL` `#aab0bd`, `SUN` `#ffd23f` |

Each game has three tones in `TONES` in `server/public/assets/scene-parts.js`: ground, lighter shape, deep. White text must be easy to read on the deep tone. Games next to each other in the selector should not share a hue.

The charcoal colours are set on `.hub` in `style.css` and apply to sign in, home and room. Games keep their own.

## Type

Bagel for the wordmark, titles and large numbers, in sentence case. Schibsted Grotesk for everything else, weight 550 to 700. Titles and subtitles are always HTML on top of a picture, never part of it. Subtitles fit on one line: about 28 characters.

## Drawing a selector banner

Banners are still pictures. They never change with the players.

1. Add the game's tones to `TONES` in `scene-parts.js`.
2. Add a function to `scenes` in `scenes.js`. It gets the three tones and returns SVG text.
3. Draw for 480 by 400. Backgrounds must reach far beyond that, because cards crop differently.
4. Keep faces, hands and symbols **above y = 270**. The title covers what is below.
5. Keep the top left corner free of anything needed, since "Proposed by" sits there.
6. Use `stand({ skin, hair, eyes, mouth, light, rim }, x, bottom, size, turn)` for a mascot. 280 to 340 is a good size for a single one.
7. Draw props from the parts in `scene-parts.js` before adding new ones. New ones have a light side and a dark side.
8. Put no `style` attributes in the SVG. The site's security policy blocks them.

Then look at it in the selector at 1440 and at 375 pixels wide, and in the lobby. You should be able to tell the game with the title covered.

## Inside the games: only the interface

This style is for a game's **interface**: panels, score lists, timers, buttons, messages, start and result screens. Take colours from `TONES` and shapes from `scene-parts.js`.

**The game itself keeps its own look.** Do not restyle what people play with: boards, figures, vehicles, tracks, landscapes, cards, pieces, effects and lighting.

- **Players keep their own characters**, exactly as they made them.
- Colours that carry meaning, such as teams, stay easy to tell apart. Nothing a player has to see may get smaller or lower in contrast.
- Hit areas, sizes, positions and timing do not change.
- Photos, maps, posters, songs and players' drawings are content. Leave them alone.
