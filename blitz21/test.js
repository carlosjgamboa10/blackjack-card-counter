// node --test blitz21/test.js
const test = require("node:test");
const assert = require("node:assert");
const Engine = require("./engine.js");
const { makeCoach } = require("./coach.js");
const { entry, follow } = require("./cheatsheet.js");
const { run, closest, seeded } = require("./simulate.js");

const card = (rank) => ({ rank, suit: "♠", value: Engine.value(rank) });
const deckOf = (...ranks) => ranks.map(card).reverse();
const points = (values, v) => Engine.place(values, v).points;

test("scores each bonus, highest only", () => {
  assert.equal(points([10, 5], 6), 400);
  assert.equal(points([1], 10), 400);
  assert.equal(points([7, 7], 7), 600);
  assert.equal(points([2, 2, 3, 4], 5), 800);
  assert.equal(points([2, 3, 4, 5], 7), 1000);
  assert.equal(points([2, 2, 2, 1], 4), 1000); // soft 21
  assert.equal(points([2, 2, 3], 10), 0);
});

test("a fifth card over 21 busts", () => {
  const r = Engine.place([2, 3, 4, 5], 10);
  assert.ok(r.bust);
  assert.equal(r.points, 0);
});

test("aces drop to 1 rather than bust", () => {
  assert.equal(Engine.total([1, 9, 5]), 15);
  assert.equal(Engine.total([1, 1]), 12);
});

test("columns clear on score and bust; third bust ends the game", () => {
  const game = Engine.newGame(Math.random, deckOf("K", "A", "K", "Q", "J", "K", "Q", "J", "K", "Q", "J", "2"));
  Engine.play(game, 0); Engine.play(game, 0);
  assert.equal(game.score, 400);
  assert.deepEqual(game.columns[0], []);
  for (let i = 0; i < 9; i++) Engine.play(game, 0);
  assert.equal(game.busts, 3);
  assert.equal(game.over, "Three busts");
  assert.equal(Engine.play(game, 1), null);
});

test("a deck is 52 distinct cards and the game ends when it runs out", () => {
  const deck = Engine.newDeck();
  assert.equal(new Set(deck.map((c) => c.rank + c.suit)).size, 52);
  const game = Engine.newGame(Math.random, deckOf("2", "3"));
  Engine.play(game, 0); Engine.play(game, 1);
  assert.equal(game.over, "Deck finished");
});

test("coach is told unseen counts but never the order", () => {
  const view = Engine.visible(Engine.newGame());
  assert.deepEqual(Object.keys(view).sort(), ["busts", "card", "columns", "unseen"]);
  assert.equal(view.unseen.reduce((a, b) => a + b), 51);
});

test("coach takes 1000 over 400 and avoids a final bust", () => {
  const coach = makeCoach();
  const unseen = [0, 3, 3, 3, 3, 3, 3, 3, 3, 3, 10];
  const opts = { random: seeded(1) };
  assert.equal(coach.advise({ columns: [[10, 4], [2, 3, 4, 5], [], []], card: 7, busts: 0, unseen }, opts).best, 1);
  assert.equal(coach.advise({ columns: [[10, 8], [10, 9], [10, 7], [6]], card: 10, busts: 2, unseen }, opts).best, 3);
});

test("coach clearly outscores the simple strategies", () => {
  const coach = makeCoach();
  const advised = run((v, random, cardsLeft) => coach.advise(v, { playouts: 60, random, cardsLeft }).best, 200);
  const simple = run(closest, 200);
  assert.ok(advised.mean - advised.error > simple.mean + simple.error, `${advised.mean} vs ${simple.mean}`);
});

test("shuffles are fair: every card is equally likely in every position", () => {
  const random = seeded(7), shuffles = 20000, seen = {};
  for (let i = 0; i < shuffles; i++) {
    Engine.newDeck(random).forEach((c, at) => { const k = `${c.rank}${c.suit}${at}`; seen[k] = (seen[k] || 0) + 1; });
  }
  const expected = shuffles / 52;
  const counts = Object.values(seen);
  assert.equal(counts.length, 52 * 52);
  const chi = counts.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0);
  const freedom = 51 * 51;
  assert.ok(Math.abs(chi - freedom) < 5 * Math.sqrt(2 * freedom), `chi-square ${chi}`);
});

test("cheat sheet describes columns and takes the highest number", () => {
  assert.equal(entry([10, 4], 2, 0), "14|2");
  assert.equal(entry([5, 4, 5], 2, 0), "14 (3 cards)|2");
  assert.equal(entry([1, 5], 2, 0), "soft 16|2");
  assert.equal(entry([10, 5], 6, 0), "score 400");
  assert.equal(entry([10, 6], 10, 1), "bust 2");
  const view = { columns: [[10, 4], [], [10, 6], [9]], card: 2, busts: 0 };
  assert.equal(follow({ "14|2": -100, "empty|2": 40, "16|2": -200, "9|2": 90 }, view), 3);
});

test("printed cheat sheet beats closest-to-21 on new decks", () => {
  const { sheet } = require("./sheet-data.js");
  const sheeted = run((v) => follow(sheet, v), 1000, 9_000_000);
  const simple = run(closest, 1000, 9_000_000);
  assert.ok(sheeted.mean - sheeted.error > simple.mean + simple.error, `${sheeted.mean} vs ${simple.mean}`);
});
