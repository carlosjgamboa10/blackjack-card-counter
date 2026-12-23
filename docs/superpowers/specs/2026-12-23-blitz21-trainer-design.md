# Four-column 21 practice trainer

**Why:** learn to score as many points as possible in a 3-minute, four-column game of 21.

**Rules**
- One shuffled 52-card deck. Each card must go in one of four columns.
- Aces are 1 or 11, face cards are 10.
- 21 = 400, three 7s = 600, five cards = 800, five cards making 21 = 1000. Only the highest applies.
- A column clears when it scores or busts.
- The game ends on the third bust, after 3 minutes, or when the deck runs out.
- *Assumed, not confirmed by the player:* deck size, ace and face values, clearing, highest-only.

**Goals:** play in a browser with no install; a coach that counts exact cards left and explains its pick;
a simulator that measures the coach against simpler strategies.

**Non-goal:** entering cards from another game. This is for practice, not live help in matches against others.

**Approaches**
1. Browser trainer plus simulator (picked): works on phone and computer.
2. Extend the Tkinter app: needs Python, no phone, built around a dealer.
3. Simulator only: nothing to practise on.

**How the coach decides:** it sees only the columns, busts, current card and counts of unseen cards, never
the deck order. For each legal column it plays out many random orders of the unseen cards using a fast
rule-of-thumb player, and picks the column with the best average final score.
