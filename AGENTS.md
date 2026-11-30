# Next Best Hire

Defaults: builder, push, no compat

A static canvas demo of 4 recommendation algorithms. No build step, no dependencies.

- Run: `npm run dev`, then open http://localhost:8788. Add `?seed=3` to replay the same world.
- Test: `npm test`.
- Deploy: `npm run deploy` sends `public/` to the Cloudflare Worker `next-best-hire` at https://recommend.superhumanthinking.com. It needs `wrangler login` or a `CLOUDFLARE_API_TOKEN`. `npm run check` is the dry run. Deploy only when Alex asks.
- `public/algos.mjs` and `public/sim.mjs` have no DOM code. Keep them that way, so `node --test` can run them.
- The simulation is seeded. Draw every random number from the `rng` passed in, never from `Math.random`.
- `window.sim` is the live simulation. Use it to drive browser checks.
- Read [the plan](docs/plan.md) before you change a rule of the world. Alex agreed those rules.
- After a change to an algorithm constant, run `npm test`. The era tests check happiness and hire share.
