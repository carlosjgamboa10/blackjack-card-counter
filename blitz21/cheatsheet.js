// Builds a cheat sheet from bot games, then tests it on decks it has never seen.
// node blitz21/cheatsheet.js [learning games per round] [test games]
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
const path = require("node:path");
const Engine = require("./engine.js");
const { makeCoach } = require("./coach.js");
const { run, closest, seeded } = require("./simulate.js");

const THREADS = 4;
const TEST_SEED = 5_000_000; // learning seeds stay far below this
const soft = (values) => values.includes(1) && Engine.total(values) !== values.reduce((a, b) => a + b, 0);

// How a person would describe the column at a glance.
function describe(col) {
  if (!col.length) return "empty";
  return `${soft(col) ? "soft " : ""}${Engine.total(col)}${col.length === 3 ? " (3 cards)" : ""}`;
}

// The sheet entry that covers putting `card` on `col`.
function entry(col, card, busts) {
  const r = Engine.place(col, card);
  if (r.points) return `score ${r.points}`;
  if (r.bust) return `bust ${busts + 1}`;
  return `${describe(col)}|${card}`;
}

function follow(sheet, view) {
  let best = 0, bestValue = -Infinity;
  view.columns.forEach((col, c) => {
    const value = sheet[entry(col, view.card, view.busts)] ?? -400;
    if (value > bestValue) { best = c; bestValue = value; }
  });
  return best;
}

// The quick system: the first rule that matches any column wins. Same wording as the page.
const QUICK = [
  ["Score 1000, 600 or 400", (o) => o.points >= 400 && o.points !== 800],
  ["Make exactly 11", (o) => !o.bust && o.after === 11 && !o.softAfter],
  ["Score 800 with a fifth card", (o) => o.points === 800],
  ["Add to a three-card column that stays at 21 or less", (o) => !o.bust && o.held === 3],
  ["Add to a column with an ace counting as 11, unless the ace is alone", (o) => !o.bust && o.soft && o.held > 1 && o.card !== 10],
  ["Start an empty column", (o) => o.held === 0],
  ["Add to a column under 11, if that takes it past 11", (o) => !o.bust && !o.soft && o.total < 11 && o.after > 11],
  ["Add to any other column under 11", (o) => !o.bust && !o.soft && o.total < 11],
  ["Take a bust, if it is your first or second", (o) => o.bust && o.busts < 2],
  ["Anything that does not bust, except on an 11", (o) => !o.bust && o.total !== 11],
  ["Anything that does not bust", (o) => !o.bust],
  ["Take the third bust", () => true],
];

function quickRule(view) {
  const options = view.columns.map((col, column) => {
    const r = Engine.place(col, view.card);
    return {
      column, card: view.card, busts: view.busts, held: col.length, total: Engine.total(col), soft: soft(col),
      points: r.points, bust: r.bust, after: r.sum, softAfter: soft(r.cards),
    };
  }).sort((a, b) => b.total - a.total); // ties go to the higher column
  for (let rule = 0; ; rule++) {
    const match = options.find(QUICK[rule][1]);
    if (match) return { rule, column: match.column };
  }
}

// Play games and note what the coach thought every option was worth.
function collect({ from, games, sheet, playouts }) {
  const coach = makeCoach();
  const notes = [];
  for (let g = from; g < from + games; g++) {
    const game = Engine.newGame(seeded(g));
    const random = seeded(1e6 + g);
    const maxCards = g % 2 ? 52 : 40;
    for (let n = 0; !game.over && n < maxCards; n++) {
      const view = Engine.visible(game);
      const { best, expected } = coach.advise(view, { playouts, random, cardsLeft: maxCards - n - 1 });
      notes.push([view.columns, view.card, view.busts, expected.map(Math.round)]);
      Engine.play(game, sheet ? follow(sheet, view) : best);
    }
  }
  return notes;
}

// Find one value per entry that best explains the coach's estimates across all noted decisions.
function fit(notes) {
  const rows = notes.map(([columns, card, busts, expected]) => ({
    keys: columns.map((col) => entry(col, card, busts)), expected,
  }));
  const sheet = {}, seen = {};
  for (const { keys } of rows) for (const k of new Set(keys)) { sheet[k] = 0; seen[k] = (seen[k] || 0) + 1; }
  for (let round = 0; round < 150; round++) {
    const sum = {}, count = {};
    for (const { keys, expected } of rows) {
      let base = 0;
      for (let c = 0; c < 4; c++) base += (expected[c] - sheet[keys[c]]) / 4;
      for (let c = 0; c < 4; c++) {
        sum[keys[c]] = (sum[keys[c]] || 0) + expected[c] - base;
        count[keys[c]] = (count[keys[c]] || 0) + 1;
      }
    }
    for (const k in sheet) sheet[k] = sum[k] / (count[k] + 3);
  }
  for (const k in sheet) sheet[k] = Math.round(sheet[k] / 10) * 10; // what gets printed is what gets tested
  return { sheet, seen };
}

function job(data) {
  if (data.kind === "collect") return collect(data);
  const coach = makeCoach();
  const player = {
    random: (v, random) => Math.floor(random() * 4),
    closest,
    sheet: (v) => follow(data.sheet, v),
    quick: (v) => quickRule(v).column,
    coach: (v, random, cardsLeft) => coach.advise(v, { playouts: 400, random, cardsLeft }).best,
  }[data.player];
  return run(player, data.games, data.from, data.maxCards);
}

const start = (data) => new Promise((resolve, reject) => {
  new Worker(__filename, { workerData: data }).once("message", resolve).once("error", reject);
});

async function pool(jobs) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: THREADS }, async () => {
    while (next < jobs.length) { const i = next++; results[i] = await start(jobs[i]); }
  }));
  return results;
}

async function learn(from, games, sheet) {
  const size = Math.ceil(games / THREADS);
  const parts = await pool(Array.from({ length: THREADS }, (_, i) => (
    { kind: "collect", from: from + i * size, games: size, sheet, playouts: 150 })));
  return parts.flat();
}

async function main() {
  const games = Number(process.argv[2]) || 1200;
  const tests = Number(process.argv[3]) || 1000;
  const first = await learn(1, games);
  // Round two follows the sheet itself, so it also learns the spots its own play leads to.
  const notes = first.concat(await learn(100_000, games, fit(first).sheet));
  const { sheet, seen } = fit(notes);
  const jobs = [52, 40].flatMap((maxCards) => ["random", "closest", "quick", "sheet", "coach"].map((player) => (
    { kind: "test", player, sheet, games: tests, from: TEST_SEED, maxCards })));
  const results = (await pool(jobs)).map((r, i) => ({
    player: jobs[i].player, maxCards: jobs[i].maxCards,
    mean: Math.round(r.mean), error: Math.round(r.error), busted: Math.round(100 * r.busted),
  }));
  console.table(results);
  const out = { games: games * 2, decisions: notes.length, tests, results, sheet, seen };
  fs.writeFileSync(path.join(__dirname, "sheet-data.js"), `globalThis.SheetData = ${JSON.stringify(out)};\nif (typeof module !== "undefined") module.exports = globalThis.SheetData;\n`);
}

module.exports = { entry, follow, fit, QUICK, quickRule };
if (!isMainThread) parentPort.postMessage(job(workerData));
else if (require.main === module) main();
