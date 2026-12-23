// Plays every strategy on the same new decks and saves the scores for the cheat sheet.
// node blitz21/backtest.js [games] [first deck seed]
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
const path = require("node:path");
const { choose } = require("./rules.js");
const { makeCoach } = require("./coach.js");
const { run, closest } = require("./simulate.js");

const THREADS = 4;

function job({ player, games, from, maxCards }) {
  const coach = makeCoach();
  return run({
    random: (v, random) => Math.floor(random() * 4),
    closest,
    rules: (v) => choose(v).column,
    coach: (v, random, cardsLeft) => coach.advise(v, { playouts: 400, random, cardsLeft }).best,
  }[player], games, from, maxCards);
}

async function main() {
  const games = Number(process.argv[2]) || 1000;
  const from = Number(process.argv[3]) || 900_000_000;
  const kinds = [52, 40].flatMap((maxCards) => ["random", "closest", "rules", "coach"].map((player) => ({ player, maxCards })));
  // Split into quarters so the slow coach games share the threads evenly.
  const size = games / THREADS;
  const jobs = kinds.flatMap((kind) => Array.from({ length: THREADS }, (_, i) => ({ ...kind, games: size, from: from + i * size })));
  const parts = [];
  let next = 0;
  await Promise.all(Array.from({ length: THREADS }, async () => {
    while (next < jobs.length) {
      const i = next++;
      parts[i] = await new Promise((resolve, reject) => {
        new Worker(__filename, { workerData: jobs[i] }).once("message", resolve).once("error", reject);
      });
    }
  }));
  const results = kinds.map((kind, k) => {
    const mine = parts.slice(k * THREADS, (k + 1) * THREADS);
    const average = (field) => mine.reduce((sum, p) => sum + p[field], 0) / THREADS;
    return { ...kind, mean: Math.round(average("mean")), error: Math.round(average("error") / Math.sqrt(THREADS)), busted: Math.round(100 * average("busted")) };
  });
  console.table(results);
  fs.writeFileSync(path.join(__dirname, "results.js"), `globalThis.Results = ${JSON.stringify({ games, results })};\n`);
}

if (!isMainThread) parentPort.postMessage(job(workerData));
else main();
