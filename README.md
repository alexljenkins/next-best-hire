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

- **Colour is taste.** Green is Pay, blue is Freedom, rose is Purpose. A person's core shows what they want. Their glow shows what the algorithm offered them last.
- **A ring is an offer.** Its 3 arcs show its mix of Pay, Freedom and Purpose. Click a ring to change the mix.
- **A hire shows a bubble.** Happiness is the share of a person's taste that the job covers.
- **The score** is the population's happiness. The mark on the bar is the best possible score with the current rings. The gap between them is the regret.
- **Drag a light** onto a ring to make that person apply there. The algorithm sees a real application.

## The 4 eras

Each era runs for 60 seconds and starts with empty algorithm memory, so each one shows its own cold start. Click the bars under the title or press the arrow keys to change era.

| Era | Algorithm | What it does | What you see |
|---|---|---|---|
| The popular | Popularity | Offers the ring with the most recent hires | 1 ring takes every hire. Happiness stays near 35% |
| The type | Content-based, implicit feedback | Offers the ring most like the jobs a person already took | 3 crowds that never sort by colour. Happiness stays near 35% |
| The crowd | User-user collaborative filtering | Offers the ring that similar people rated highest | Colours sort to their rings in about 25 seconds. Happiness reaches about 60% |
| The gambler | Thompson sampling on top of the crowd | Samples a guess per ring and offers the best guess | The same sort, with dashed test offers. Happiness reaches about 60% |

With the default rings the best possible score is about 65%, because few people want only 1 thing.

## What the simulation shows, and what it does not

- Popularity and content-based filtering never ask whether a person was happy. Both stay at the level of a random offer.
- Collaborative filtering reaches about 94% of the best possible score within 30 seconds.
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
