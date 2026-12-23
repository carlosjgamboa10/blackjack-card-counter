// The cheat sheet: for each card, the first rule that matches any column wins.
(function (root) {
  const Engine = typeof module !== "undefined" ? require("./engine.js") : root.Engine;
  const fits = (o) => !o.bust;
  const low = (o) => fits(o) && !o.soft && o.held > 0 && o.total <= 10;

  const RULES = [
    { name: "Take any score.", more: "1000, 800, 600 or 400.", test: (o) => o.points > 0 },
    { name: "Make exactly 11.", more: "9+2, 8+3, 7+4 or 6+5. Any ten then makes 21.", test: (o) => fits(o) && o.after === 11 && !o.softAfter },
    { name: "Holding a ten?", more: "Empty column first, then your lowest column of 10 or less.", lowest: true, test: (o) => o.card === 10 && (o.held === 0 || low(o)) },
    { name: "Three-card column,", more: "if the card fits. One more after that scores 800 or better.", test: (o) => fits(o) && o.held === 3 },
    { name: "Two-card column of 10 or less.", more: "You are building toward five cards.", test: (o) => low(o) && o.held === 2 },
    { name: "Empty column.", more: "", test: (o) => o.held === 0 },
    { name: "Ace column", more: "with two or more cards, while the ace counts as 11.", test: (o) => fits(o) && o.soft && o.held > 1 },
    { name: "Ace or 2 on a two-card 12 or 13.", more: "", test: (o) => fits(o) && o.held === 2 && !o.soft && (o.total === 12 || o.total === 13) && o.card <= 2 },
    { name: "Any column of 10 or less.", more: "", test: low },
    { name: "Two-card column of 12 or more,", more: "if it stays at 17 or less.", test: (o) => fits(o) && o.held === 2 && !o.soft && o.total >= 12 && o.after <= 17 },
    { name: "Take a bust,", more: "if it is your first or second. Never bust a four-card column.", test: (o) => o.bust && o.held < 4 && o.busts < 2 },
    { name: "Last resort:", more: "anything that fits, covering an 11 last of all.", test: (o) => fits(o) && o.total !== 11 },
    { name: "Last resort:", more: "cover an 11.", hidden: true, test: fits },
    { name: "Last resort:", more: "bust.", hidden: true, test: () => true },
  ];

  const isSoft = (values) => values.includes(1) && Engine.total(values) !== values.reduce((a, b) => a + b, 0);

  // view: { columns, card, busts }. Ties: biggest score, then avoid matching another column's total, then higher column.
  function choose(view) {
    const options = view.columns.map((values, column) => {
      const r = Engine.place(values, view.card);
      const after = r.cards.length ? r.sum : 0;
      return {
        column, card: view.card, busts: view.busts, held: values.length, total: Engine.total(values), soft: isSoft(values),
        points: r.points, bust: r.bust, after: r.sum, softAfter: isSoft([...values, view.card]),
        matches: after > 0 && view.columns.some((other, i) => i !== column && Engine.total(other) === after),
      };
    });
    for (const rule of RULES) {
      const found = options.filter(rule.test);
      if (!found.length) continue;
      found.sort((a, b) => b.points - a.points || a.matches - b.matches
        || (rule.lowest ? a.total - b.total : b.total - a.total));
      return { rule, column: found[0].column };
    }
  }

  const api = { RULES, choose };
  if (typeof module !== "undefined") module.exports = api;
  else root.Rules = api;
})(globalThis);
