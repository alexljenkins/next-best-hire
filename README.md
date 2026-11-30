# Next Best Hire

An interactive simulation of recommendation algorithms, told as a job market.

![The era of the crowd, with the VIP in the market](docs/screenshot.png)

Each light is a candidate. Each ring is a job offer. An algorithm decides which ring each candidate sees next. The same maths drives shopper promos: candidate = shopper, job offer = promo, hire = purchase.

## Run it

```bash
npm run dev    # http://localhost:8788
npm test
```

There is no build step and there are no dependencies. `public/` is the whole site. Add `?seed=3` to the URL to replay the same world.

## How to read the screen

- **Colour is taste.** Green is Pay, blue is Freedom, rose is Purpose. A person's core shows what they want. Their glow shows the offer the algorithm sent them last.
- **A ring is an offer.** Its 3 arcs show its mix of Pay, Freedom and Purpose. Click a ring to change the mix.
- **A hire shows a bubble.** Happiness is the share of a person's taste that the job covers.
- **The score** is the population's happiness in their last jobs. The mark on the bar is the score if every person took their best ring right now. The gap between them is the regret.
- **The text by each ring** counts the people whose last job was there, and gives their mean happiness. The 3 rings add up to the score.
- **The panel under the title** names the algorithm. It says how it works, when it is the best choice, when it is the worst, and its main flaw in practice. The 4 bars in it show the era time, and a click on a bar starts that era.
- **Click a light** to see what that person wants and the rings of their last 3 jobs.
- **Drag a light** onto a ring to make that person apply there. The algorithm sees a real application.

## The 4 eras

Each era runs for 36 seconds and starts with empty algorithm memory, so each one shows its own cold start. Click the bars in the panel or press the arrow keys to change era. Each change dims the market and names the new algorithm in the centre. The market waits there until you click anywhere. The VIP arrives after 90 seconds. The first time era 1 runs, 3 hints show how to play.

| Era | Algorithm | What it does | What you see |
|---|---|---|---|
| The popular | Popularity | Favours the rings with the most recent hires, by a weighted draw | 1 ring soon takes almost every hire. Happiness stays near 33% |
| The type | Content-based, implicit feedback | Offers the ring most like the jobs a person already took | 3 crowds that never sort by colour. Happiness stays near 35% |
| The crowd | User-user collaborative filtering | Offers the ring that similar people rated highest | Colours sort to their rings in about 20 seconds. Happiness reaches about 57% |
| The gambler | Bandit: Gaussian exploration around the crowd's predictions | Draws a guess per ring and offers the best guess | The same sort, with dashed test offers. Happiness reaches about 54% |

With the default rings the best possible score is about 65%, because few people want only 1 thing.

## What the simulation shows, and what it does not

- Popularity and content-based filtering never ask whether a person was happy. Both stay at the level of a random offer.
- The content-based era gets a weak signal on purpose. People here accept every offer, so a hire says nothing about taste. Real shoppers can refuse, which makes a purchase a better signal than a hire is here. Collaborative filtering gets the true happiness ratings, so the 2 eras do not compete on equal data.
- The bandit is in the style of Thompson sampling, and it is not a full one. Ratings here are exact, so it keeps no posterior over rewards. The width of a guess depends only on how recently the person visited that ring.
- A ring that changes its mix keeps its old ratings. The crowd and the gambler then send the old fans back until new ratings replace the old ones.
- Collaborative filtering reaches close to 90% of the best possible score within its 36 seconds.
- The bandit does not beat collaborative filtering here. With 3 rings and exact ratings there is little left to explore, and each test offer costs happiness. Over 5 minutes the bandit holds about 2 points more, because nobody in the crowd era re-tests a ring they left.
- Taste moves 10 to 20 points after every hire, so every algorithm chases a moving target and none reaches the best possible mark.

## Files

| File | Holds |
|---|---|
| `public/algos.mjs` | The 4 recommenders, as pure functions |
| `public/sim.mjs` | People, rings, taste changes and scores. Seeded and deterministic |
| `public/render.mjs` | Canvas drawing |
| `public/main.mjs` | The loop, the pointer and the header |
| `tests/sim.test.mjs` | Checks for the maths, each algorithm and the era outcomes |
| `docs/plan.md` | The agreed design and the decisions made during the build |

The title font is Instrument Serif, under the [SIL Open Font License](public/fonts/OFL.txt).
