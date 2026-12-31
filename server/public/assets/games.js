/** The filters in the lobby's game picker. */
export const groups = { action: "Action", words: "Words and quiz", draw: "Draw and bluff", cards: "Cards and board" };

/** `group` is one of the filters above, `short` is the line below the name in the picker. */
export const games = {
  geobingo: {
    group: "words",
    short: "Find things in Street View",
    name: "Geo Bingo",
    about: "Everyone hunts for the same things in Street View. Then you vote on what counts.",
  },
  scribble: {
    group: "draw",
    short: "Draw a word, guess the rest",
    name: "Scribble",
    about: "One person draws a word. Everyone else races to guess it.",
  },
  beatguess: {
    group: "words",
    short: "Name the song first",
    name: "Beat Guess",
    about: "A hit starts to play. Type the title before everyone else does, and name the artist for extra points.",
  },
  posterguess: {
    group: "words",
    short: "Name the blurred poster",
    name: "Poster Guess",
    about: "A poster starts out very blurred and slowly gets clearer. Type the name of the movie, series or anime before everyone else does.",
  },
  crosswired: {
    group: "action",
    short: "Blind, deaf, mute, one bomb",
    name: "Crosswired",
    about: "One of you is blind, one is deaf and one is mute, and together you defuse a bomb. For 3 to 6 players, with voice chat in the game.",
  },
  fuse: {
    group: "words",
    short: "Beat the bomb with a word",
    name: "Short Fuse",
    about: "Find a word with the letters on the bomb and pass it on before it goes off. The last one standing wins.",
  },
  golf: {
    group: "action",
    short: "Everyone putts at once",
    name: "Mini Golf",
    about: "Everyone plays at once. Bank it off the rails, jump a gap, bounce it off a spring. Alone or in teams.",
  },
  geoduel: {
    group: "words",
    short: "Work out where you are",
    name: "Geo Duel",
    about: "You are dropped somewhere in Street View. Work out where, and pin it closer than the other team to take their health.",
  },
  luegen: {
    group: "cards",
    short: "Lie about your cards",
    name: "Lügen",
    about: "Play cards face down and say what they are, true or not. Get rid of all of them before anyone else.",
  },
  wordhints: {
    group: "words",
    short: "One hint for several words",
    name: "Word Hints",
    about: "Two teams race to find their secret words among 25 on the board. Only your scout knows which ones are yours, and gives one-word hints that fit several of them at once. Pick the wasp nest and you lose.",
  },
  poker: {
    group: "cards",
    short: "Texas hold'em for play chips",
    name: "Poker",
    about: "Texas hold'em for play chips. Bet, bluff and go all in until you have everyone's chips.",
  },
  curves: {
    group: "action",
    short: "Eat, grow, cut them off",
    name: "Curves",
    about: "Steer a hungry snake, eat to grow, and make the others crash into you. Whoever crashes becomes food. The longest snake wins, alone or in teams.",
  },
  turf: {
    group: "action",
    short: "Draw loops, take the land",
    name: "Turf",
    about: "Leave your land, draw a loop and get back to make it yours. Cross someone's trail to catch them, and guard your own. Alone or in teams.",
  },
  blast: {
    group: "action",
    short: "Bombs, crates, power-ups",
    name: "Blast",
    about: "Drop bombs, blow up crates and collect what is inside. The last one standing wins, and the arena shrinks.",
  },
  tanks: {
    group: "action",
    short: "Aim, mind the wind, fire",
    name: "Tanks",
    about: "Set angle and power, mind the wind, and blow the hill out from under your friends. Alone or in teams.",
  },
  sketchphone: {
    group: "draw",
    short: "Telephone with drawings",
    name: "Sketch Phone",
    about: "Write a sentence, draw what someone else wrote, describe what someone else drew. In the end you see what became of it.",
  },
  punchline: {
    group: "draw",
    short: "The funnier answer wins",
    name: "Punchline",
    about: "Two people finish the same silly sentence. Everyone else votes for the funnier answer.",
  },
  imposter: {
    group: "draw",
    short: "One of you is faking it",
    name: "Imposter",
    about: "Everyone knows the secret word but one. Give a hint that proves you know it without giving it away, then vote.",
  },
  lastcard: {
    group: "cards",
    short: "Match colours and numbers",
    name: "Last Card",
    about: "Match the colour or the number and get rid of your cards. Say it when you are down to one.",
  },
  stadtlandfluss: {
    group: "words",
    short: "One letter, many categories",
    name: "Stadt Land Fluss",
    about: "One letter, several categories, and the first one who is done stops the clock. Then everyone votes out what does not count.",
  },
  cloudstead: {
    group: "cards",
    short: "Settle, trade and build",
    name: "Cloudstead",
    about: "Settle a land of fields and storms. The dice bring goods, your friends have the ones you need, and the first with enough stars wins.",
  },
  typerace: {
    group: "action",
    short: "Type fast to run fast",
    name: "Type Race",
    about: "Everyone types the same text, and your character runs as fast as you write.",
  },
};
