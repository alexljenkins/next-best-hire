# Next Best Hire

A job market made of light. 4 recommendation algorithms take turns at running it, and you watch who ends up happy.

**Play it at [recommend.superhumanthinking.com](https://recommend.superhumanthinking.com).**

![The era of the crowd](docs/market.jpg)

Each light is a person who wants a job. Each ring is a job offer. Colour is what a person wants and what a job gives. Green is pay, blue is freedom, rose is purpose. An algorithm decides which job each person hears about next.

Change the nouns and you have a shop. A person is a shopper, a job offer is a promo, a hire is a purchase. Who to show what, and when, is the same question.

## 4 eras, 4 ideas

A new algorithm takes over the market every 36 seconds.

![A new era starts](docs/announce.jpg)

| Era | The idea | What happens |
|---|---|---|
| The popular | Offer everyone the job that most people took lately | 1 job takes the whole market. Happiness stays near 33% |
| The type | Offer each person more of what they took before | A random first job decides the rest. Happiness stays near 34% |
| The crowd | Offer the job that similar people rated highest | People sort to the jobs that fit them. Happiness reaches about 57% |
| The gambler | Trust the crowd, and sometimes test something new | The same sort, with a few test offers. Happiness is about 54% |

The mark on the happiness bar is the best possible score, about 65%. No era reaches it.

## What it shows

No algorithm wins alone. Each one is the right answer in 1 situation and the wrong answer in the next.

- Popularity needs no data, so it is all you have for a stranger. It never learns what that stranger wants.
- "More of the same" works from a person's own history. It reads "took it" as "liked it", and people get stuck.
- The crowd learns real taste from ratings. It has nothing for a new person, and it keeps sending old fans to a job that changed.
- The gambler keeps testing, so it sees a change. Every test gives someone a worse job.

![One person's story: wants freedom and purpose, keeps getting pay](docs/profile.jpg)

The best result needs a combination. Use popularity for a new person, the crowd once ratings exist, and a few tests to keep up with change. That is true for happiness here, and for sales, clicks or any other number you want to push up.

The last era is a first step that way, because it is the crowd and the gambler together. With only 3 jobs there is little left to discover, so its tests cost about as much as they find. A real shop has thousands of offers that change every week, and there the tests pay.

## Play with it

- Click a light to see what that person wants and the last 3 jobs they got.
- Click a ring and move its sliders to change the job offer. The best possible mark moves with you.
- Drag a light onto a ring to give that person a job by hand.
- Click a bar in the panel, or press the arrow keys, to change era.
- Stay for 90 seconds. Someone arrives.

## Run it

```bash
npm run dev    # http://localhost:8788
npm test
```

It is a static site with no dependencies, and `public/` is all of it. The rules, the decisions and the limits of the simulation are in [docs/plan.md](docs/plan.md).

The title font is Instrument Serif, under the [SIL Open Font License](public/fonts/OFL.txt).
