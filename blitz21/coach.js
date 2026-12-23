// Picks a column from what the player can see: columns, busts, card, and unseen card counts.
(function (root) {
  const Engine = typeof module !== "undefined" ? require("./engine.js") : root.Engine;
  const { COLUMNS, MAX_BUSTS, place, total } = Engine;

  // Rule-of-thumb settings, tuned with simulate.js.
  const DEFAULTS = { fade: 0.97, skipCost: 50, bust: [200, 400], lastBustPerCard: 90 };

  // Number every reachable column so playouts are table lookups.
  const key = (values) => [...values].sort((a, b) => a - b).join();
  const ids = new Map([["", 0]]);
  const states = [[]];
  const NEXT = [], POINTS = [], BUST = [];
  for (let s = 0; s < states.length; s++) {
    for (let v = 1; v <= 10; v++) {
      const r = place(states[s], v);
      const k = key(r.cards);
      if (!ids.has(k)) { ids.set(k, states.length); states.push(r.cards); }
      NEXT[s * 11 + v] = ids.get(k);
      POINTS[s * 11 + v] = r.points;
      BUST[s * 11 + v] = r.bust ? 1 : 0;
    }
  }

  // Long-run worth of each column shape, assuming cards it dislikes can go elsewhere at a small cost.
  function columnWorth(settings) {
    let worth = new Float64Array(states.length);
    for (let round = 0; round < 80; round++) {
      const next = new Float64Array(states.length);
      for (let s = 0; s < states.length; s++) {
        let sum = 0;
        for (let v = 1; v <= 10; v++) {
          const i = s * 11 + v;
          const take = POINTS[i] - BUST[i] * settings.bust[0] + worth[NEXT[i]];
          sum += (v === 10 ? 4 : 1) * Math.max(take, worth[s] - settings.skipCost);
        }
        next[s] = settings.fade * sum / 13;
      }
      worth = next;
    }
    return worth;
  }

  function makeCoach(overrides = {}) {
    const settings = { ...DEFAULTS, ...overrides };
    const worth = columnWorth(settings);

    function quickPick(cols, v, busts, cardsLeft) {
      let best = 0, bestGain = -Infinity;
      for (let c = 0; c < COLUMNS; c++) {
        const i = cols[c] * 11 + v;
        let gain = POINTS[i] + worth[NEXT[i]] - worth[cols[c]];
        if (BUST[i]) gain -= busts === MAX_BUSTS - 1 ? settings.lastBustPerCard * cardsLeft : settings.bust[busts];
        if (gain > bestGain) { bestGain = gain; best = c; }
      }
      return best;
    }

    const toIds = (view) => view.columns.map((col) => ids.get(key(col)));
    const listUnseen = (view) => view.unseen.flatMap((n, v) => Array(n).fill(v));

    function quick(view) {
      return quickPick(toIds(view), view.card, view.busts, listUnseen(view).length);
    }

    // cardsLeft: how many more cards there is time to play.
    function advise(view, { playouts = 400, cardsLeft = Infinity, random = Math.random } = {}) {
      const start = toIds(view);
      const deck = listUnseen(view);
      const horizon = Math.min(deck.length, Math.max(0, cardsLeft));
      const sums = Array(COLUMNS).fill(0);
      const twin = start.map((s) => start.indexOf(s)); // identical columns share one result
      const cols = [0, 0, 0, 0];
      for (let n = 0; n < playouts; n++) {
        for (let i = 0; i < horizon; i++) {
          const j = i + Math.floor(random() * (deck.length - i));
          const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
        }
        // Every column is judged on the same shuffles, which removes most of the luck.
        for (let first = 0; first < COLUMNS; first++) {
          if (twin[first] !== first) continue;
          for (let c = 0; c < COLUMNS; c++) cols[c] = start[c];
          let busts = view.busts, score = 0, pick = first, v = view.card;
          for (let i = 0; ; i++) {
            const t = cols[pick] * 11 + v;
            score += POINTS[t];
            busts += BUST[t];
            cols[pick] = NEXT[t];
            if (busts >= MAX_BUSTS || i >= horizon) break;
            v = deck[i];
            pick = quickPick(cols, v, busts, horizon - i - 1);
          }
          sums[first] += score;
        }
      }
      const expected = twin.map((c) => sums[c] / playouts);
      let best = 0;
      for (let c = 1; c < COLUMNS; c++) if (expected[c] > expected[best]) best = c;
      return { best, expected, why: explain(view, best) };
    }

    return { quick, advise };
  }

  function explain(view, column) {
    const held = view.columns[column];
    const r = place(held, view.card);
    if (r.points) return `makes ${r.reason}, +${r.points}`;
    if (r.bust) return `busts, but costs least from here (bust ${view.busts + 1} of ${MAX_BUSTS})`;
    let scoring = 0, unseen = 0;
    for (let v = 1; v <= 10; v++) {
      unseen += view.unseen[v];
      if (place(r.cards, v).points) scoring += view.unseen[v];
    }
    const shape = `${held.length ? "builds to" : "starts at"} ${total(r.cards)}`;
    return scoring ? `${shape}; ${scoring} of ${unseen} unseen cards would score there` : shape;
  }

  const api = { makeCoach, explain };
  if (typeof module !== "undefined") module.exports = api;
  else root.Coach = api;
})(globalThis);
