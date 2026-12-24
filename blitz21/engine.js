// Rules of the four-column 21 game. No strategy and no display code.
(function (root) {
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const SUITS = ["♠", "♥", "♦", "♣"];
  const COLUMNS = 4;
  const MAX_BUSTS = 3;
  const GAME_SECONDS = 180;

  // Aces are 1 here; total() promotes one to 11 when it fits.
  function value(rank) {
    if (rank === "A") return 1;
    return "JQK".includes(rank) ? 10 : Number(rank);
  }

  function total(values) {
    const hard = values.reduce((sum, v) => sum + v, 0);
    return values.includes(1) && hard + 10 <= 21 ? hard + 10 : hard;
  }

  // What happens when card value `v` joins a column holding `values`.
  function place(values, v) {
    const cards = [...values, v];
    const sum = total(cards);
    if (sum > 21) return { cards: [], sum, points: 0, bust: true, reason: "bust" };
    let points = 0;
    let reason = "";
    if (cards.length === 5 && sum === 21) [points, reason] = [1000, "five cards making 21"];
    else if (cards.length === 5) [points, reason] = [800, "five cards"];
    else if (cards.length === 3 && cards.every((c) => c === 7)) [points, reason] = [600, "three 7s"];
    else if (sum === 21) [points, reason] = [400, "21"];
    return { cards: points ? [] : cards, sum, points, bust: false, reason };
  }

  function newDeck(random = Math.random) {
    const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit, value: value(rank) })));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function newGame(random = Math.random, deck = newDeck(random)) {
    const game = {
      deck, columns: Array.from({ length: COLUMNS }, () => []),
      current: null, score: 0, busts: 0, over: "",
    };
    game.current = game.deck.pop();
    return game;
  }

  function play(game, column) {
    if (game.over || !game.columns[column]) return null;
    const card = game.current;
    const result = place(game.columns[column].map((c) => c.value), card.value);
    game.columns[column] = result.points || result.bust ? [] : [...game.columns[column], card];
    game.score += result.points;
    if (result.bust) game.busts += 1;
    game.current = game.deck.pop() || null;
    if (game.busts >= MAX_BUSTS) game.over = "Three busts";
    else if (!game.current) game.over = "Deck finished";
    return { ...result, card };
  }

  // Everything a player may legitimately know. Deliberately drops the deck order.
  function visible(game) {
    const unseen = Array(11).fill(0);
    for (const card of game.deck) unseen[card.value] += 1;
    return {
      columns: game.columns.map((col) => col.map((c) => c.value)),
      card: game.current.value, busts: game.busts, unseen,
    };
  }

  const api = { RANKS, COLUMNS, MAX_BUSTS, GAME_SECONDS, value, total, place, newDeck, newGame, play, visible };
  if (typeof module !== "undefined") module.exports = api;
  else root.Engine = api;
})(globalThis);
