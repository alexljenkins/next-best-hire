# Plan: Next Best Hire

A portfolio demo of recommendation algorithms, told as a job market. Each dot is a candidate. Each tower is a job posting. The same maths drives shopper promos: candidate = shopper, posting = promo, hire = purchase.

## Agreed with Alex

- Dark mode. Dots of light only. No character art.
- 3 traits: Pay, Freedom, Purpose. Every mix is 3 whole numbers that sum to 100.
- 3 towers, all controlled by the player. Default mixes are 100/0/0, 0/100/0, 0/0/100. Seats are unlimited.
- A click on a tower opens a popup with 3 linked sliders. A slider that goes up takes equally from the other 2. OK or a click outside closes it.
- A click on a dot opens its profile. Click and hold drags a dot. A dot dropped on a tower applies there.
- A dot takes a job, leaves the market for about 5 seconds, then comes back with new history.
- Taste changes: a full random mix on spawn, 10 to 20 points moved on each hire, and a slow drift of 1 point (the chance ramps from 0% to 99% per second, and resets after each move).
- Happiness is the overlap between the dot's taste and the tower's mix. Each hire shows an emoji and a % in a bubble.
- The score header shows population happiness and a mark for the best possible happiness with the current towers. The gap is the regret.
- Eras cycle automatically and by hand. Each era shows its name and 1 line that says what the algorithm does.
- The VIP spawns at 30 seconds. The header counts down to it. It is gold, 2 to 5 times brighter, cannot be dragged, and its profile reads Alex Jenkins with every trait at max and a score of "must hire".
- No legend and no CV link.

## Eras

| Era | Algorithm | Rule |
|---|---|---|
| The popular | Popularity | Offer the tower with the most recent hires |
| The type | Content-based, implicit feedback | Offer the tower most like the jobs the dot already took |
| The crowd | User-user collaborative filtering | Offer the tower that similar dots rated highest |
| The gambler | Thompson sampling bandit, per dot | Sample a guess for each tower, offer the best guess |

Each era starts with empty algorithm memory, so every era shows its own cold start.

## Decisions made during the build

- Cut matrix factorization, graph walk, two-tower and diversity re-rank. With 3 towers they look the same as the crowd era.
- Colour encodes taste. A dot's core is what it wants. Its glow is what the algorithm offers it now.
- A slow turnover replaces a few dots with new ones, so cold start stays visible in every era.
- Static files only. No build step and no dependencies. `node --test` checks the simulation.

## Files

- `public/algos.mjs`: the 4 recommenders, pure functions.
- `public/sim.mjs`: the world, dots, towers, taste changes and scores. Seeded and deterministic.
- `public/render.mjs`: canvas drawing.
- `public/main.mjs`: the loop, input and header.
- `tests/`: `node --test` checks for the algorithms and the simulation.
