// Compares strategies on the same decks: node blitz21/simulate.js [games] [playouts] [cards played]
const Engine = require("./engine.js");
const { makeCoach } = require("./coach.js");

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fill whichever column gets closest to 21 without busting.
function closest(view) {
  let best = 0, bestSum = -1;
  view.columns.forEach((col, c) => {
    const r = Engine.place(col, view.card);
    if (!r.bust && r.sum > bestSum) { best = c; bestSum = r.sum; }
  });
  return best;
}

function run(pick, games, firstSeed = 1, maxCards = 52) {
  const scores = [];
  let busted = 0;
  for (let g = 0; g < games; g++) {
    const game = Engine.newGame(seeded(firstSeed + g));
    const random = seeded(1e6 + firstSeed + g);
    for (let n = 0; !game.over && n < maxCards; n++) Engine.play(game, pick(Engine.visible(game), random, maxCards - n - 1));
    if (game.busts >= Engine.MAX_BUSTS) busted += 1;
    scores.push(game.score);
  }
  const mean = scores.reduce((a, b) => a + b, 0) / games;
  const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / games);
  return { mean, error: 1.96 * sd / Math.sqrt(games), busted: busted / games };
}

module.exports = { run, closest, seeded };

if (require.main === module) {
  const games = Number(process.argv[2]) || 1000;
  const playouts = Number(process.argv[3]) || 400;
  const coach = makeCoach();
  const players = {
    "Random": (v, random) => Math.floor(random() * 4),
    "Closest to 21": closest,
    "Rule of thumb": (v) => coach.quick(v),
    "Coach": (v, random, cardsLeft) => coach.advise(v, { playouts, random, cardsLeft }).best,
  };
  for (const maxCards of process.argv[4] ? [Number(process.argv[4])] : [52, 35]) {
    console.log(`\n${games} games, up to ${maxCards} cards played`);
    for (const [name, pick] of Object.entries(players)) {
      const r = run(pick, games, 1, maxCards);
      console.log(`${name.padEnd(15)} ${r.mean.toFixed(0).padStart(6)} ±${r.error.toFixed(0).padEnd(4)} lost to 3 busts: ${(100 * r.busted).toFixed(0)}%`);
    }
  }
}
