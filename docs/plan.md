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
- An era change dims the market and announces the new era in the centre, with the algorithm name and 1 sentence that says what it does. The market waits until the player clicks anywhere.
- An info panel under the era title replaces the old motto. It gives 4 labelled facts: how the algorithm works, when it is best, when it is worst, and its main flaw in practice.
- The first time era 1 runs, 3 soft hints show 1 at a time, outside the triangle: click a ball, click a ring, grab a ball.
- A dot's profile shows the ring mix of its last 3 jobs, with the mood and the %.
- Each tower shows, on its outside, how many people go there and how happy they are on average.
- The VIP spawns at 90 seconds. The header counts down to it. It is gold, 2 to 5 times brighter, cannot be dragged, and its profile reads Alex with every trait at max and a score of "must hire".
- No legend and no CV link. The 3 hints in era 1 are the only how-to text.

## Eras

| Era | Algorithm | Rule |
|---|---|---|
| The popular | Popularity | Favour the towers with the most recent hires, by a weighted draw |
| The type | Content-based, implicit feedback | Offer the tower most like the jobs the dot already took |
| The crowd | User-user collaborative filtering | Offer the tower that similar dots rated highest |
| The gambler | Bandit: Gaussian exploration around the crowd's predictions | Draw a guess for each tower, offer the best guess |

Each era runs for 36 seconds and starts with empty algorithm memory, so every era shows its own cold start.

## Decisions made during the build

- Cut matrix factorization, graph walk, two-tower and diversity re-rank. With 3 towers they look the same as the crowd era.
- Colour encodes taste. A dot's core is what it wants. Its glow is the mix of the offer it got last.
- A tower is drawn as a ring. Its 3 arcs show its mix.
- The gambler uses the crowd's predictions as the centre of each guess. A bandit per dot with no shared knowledge scored about 5 points lower and looked like a worse crowd era.
- The crowd and the gambler score about the same in 1 era. With 3 towers and exact ratings, collaborative filtering already reaches close to 90% of the best possible score. Rating noise or more towers would separate them. Alex has not decided this.
- A tower that changes its mix keeps its old ratings. This is the stale history lesson of the crowd era, as agreed in chat.
- The best possible mark uses tastes and towers as they stand now, so it moves while a slider moves.
- An era change sends dots with a pending offer back to the plaza, so an old offer does not teach the new algorithm.
- A slow turnover replaces 1 dot every 1.5 seconds, so cold start stays visible in every era.
- Dots walk back to a central plaza after each job. Dots give the VIP room.
- The VIP is not hired. Every tower sends a gold pulse to it.
- The simulation waits during an announcement, so no part of an era runs unseen. Enter, Space and Escape also continue. A click on the current era's bar restarts the era and announces it again.
- The 4 era bars moved into the info panel. They are the only mouse and touch control for the eras, so they stay.
- On a screen under 900 px wide the info panel starts closed, because it would cover the market.
- Each hint shows for 8 seconds of the first 28. On a screen under 640 px wide the hints sit at the bottom, with no tail.
- A tower's stats count the people whose last job was there, and the mean happiness of those jobs. The 3 towers then add up to the main score.
- A tower's stats sit beyond its queue of applicants. On a screen under 640 px wide, the top tower's stats move to its right side, because the header is above it.
- The site is its own Cloudflare Worker with static assets, on the custom domain recommend.superhumanthinking.com. It is not a folder in the superhumanthinking repo, so a deploy of 1 site cannot break the other.
- Static files only. No build step and no dependencies. `node --test` checks the simulation.

## Limits of the simulation

- Popularity and content-based filtering never ask whether a person was happy. Both stay at the level of a random offer.
- The content-based era gets a weak signal on purpose. People here accept every offer, so a hire says nothing about taste. Real shoppers can refuse, which makes a purchase a better signal than a hire is here. Collaborative filtering gets the true happiness ratings, so the 2 eras do not compete on equal data.
- The bandit is in the style of Thompson sampling, and it is not a full one. Ratings here are exact, so it keeps no posterior over rewards. The width of a guess depends only on how recently the person visited that tower.
- The bandit does not beat collaborative filtering here. With 3 towers and exact ratings there is little left to explore, and each test offer costs happiness. Over 5 minutes the bandit holds about 2 points more, because nobody in the crowd era re-tests a tower they left.
- Taste moves 10 to 20 points after every hire, so every algorithm chases a moving target and none reaches the best possible mark.
- Measured over 1 era of 36 seconds: popular about 33%, type about 34%, crowd about 57%, gambler about 54%, best possible about 65%.

## Files

- `public/algos.mjs`: the 4 recommenders, pure functions.
- `public/sim.mjs`: the world, dots, towers, taste changes and scores. Seeded and deterministic.
- `public/render.mjs`: canvas drawing.
- `public/main.mjs`: the loop, input and header.
- `tests/`: `node --test` checks for the algorithms and the simulation.
- `window.sim`: the live simulation, for the console and for browser checks.
