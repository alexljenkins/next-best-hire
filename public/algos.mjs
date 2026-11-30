// The 4 recommenders. Each one answers the same question:
// "Which of the 3 towers do we offer this person next?"
//
// A mix is 3 whole numbers that sum to 100: [Pay, Freedom, Purpose].
// A rating is how happy a person was with a job, from 0 to 100.

export const TRAITS = ['Pay', 'Freedom', 'Purpose'];

// Happiness: the share of a person's taste that the job covers.
export const overlap = (a, b) => Math.min(a[0], b[0]) + Math.min(a[1], b[1]) + Math.min(a[2], b[2]);

// What an algorithm may know about one person. It starts empty in every era.
export const newMemory = () => ({
  profile: null, // average mix of the jobs taken, recent jobs first
  ratings: [null, null, null], // latest rating per tower
  visits: [0, 0, 0], // visits per tower, old visits fade
});

const RECENT = 0.6; // weight of the newest job in a profile
const FORGET = 0.8; // each new job fades the old visit counts
const POPULAR_POWER = 8; // above 1, so the leader takes more than its share
const POPULAR_START = 6; // head start for every tower, so the first hire does not decide the era
const NEIGHBOUR_GAP = 40; // rating gap at which 2 people stop being neighbours
const GAMBLE = 10; // how wild a guess about an unvisited tower is

export function learn(memory, tower, mix, rating) {
  memory.profile = memory.profile
    ? memory.profile.map((value, i) => (1 - RECENT) * value + RECENT * mix[i])
    : [...mix];
  memory.ratings[tower] = rating;
  memory.visits = memory.visits.map(count => count * FORGET);
  memory.visits[tower] += 1;
}

const anyTower = rng => Math.floor(rng() * 3);

function best(scores, rng) {
  const top = Math.max(...scores);
  const ties = [0, 1, 2].filter(i => scores[i] === top);
  return ties[Math.floor(rng() * ties.length)];
}

function sample(weights, rng) {
  const roll = rng() * (weights[0] + weights[1] + weights[2]);
  return roll < weights[0] ? 0 : roll < weights[0] + weights[1] ? 1 : 2;
}

function gauss(rng) {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

// Popularity: favour what most people chose lately. It ignores the person.
// The pick is a weighted draw, so a trailing tower can still win. It rarely does.
function popular(_person, { towers }, rng) {
  return { pick: sample(towers.map(tower => (tower.heat + POPULAR_START) ** POPULAR_POWER), rng) };
}

// Content-based, implicit feedback: a job taken counts as a job liked.
// It reads the towers' mixes, and it never asks whether the person was happy.
// People here accept every offer, so a hire says nothing about taste. That is the trap.
function type(person, { towers }, rng) {
  const { profile } = person.memory;
  if (!profile) return { pick: anyTower(rng) };
  return { pick: best(towers.map(tower => overlap(profile, tower.mix)), rng) };
}

// User-user collaborative filtering: predict a rating from people who rated like you.
// It never reads a mix. It only knows who was happy where.
export function predict(person, people) {
  const mine = person.memory.ratings;
  const near = [0, 0, 0], nearWeight = [0, 0, 0], all = [0, 0, 0], allCount = [0, 0, 0];
  for (const other of people) {
    if (other === person) continue;
    const theirs = other.memory.ratings;
    let gap = 0, shared = 0;
    for (let i = 0; i < 3; i++) {
      if (theirs[i] === null) continue;
      all[i] += theirs[i];
      allCount[i] += 1;
      if (mine[i] !== null) { gap += Math.abs(mine[i] - theirs[i]); shared += 1; }
    }
    if (!shared) continue;
    const closeness = Math.max(0, 1 - gap / shared / NEIGHBOUR_GAP) ** 2;
    for (let i = 0; i < 3; i++) {
      if (theirs[i] === null) continue;
      near[i] += closeness * theirs[i];
      nearWeight[i] += closeness;
    }
  }
  // Own experience first, then the neighbours, then everyone, then a neutral 50.
  return mine.map((rating, i) => rating
    ?? (nearWeight[i] > 0.5 ? near[i] / nearWeight[i] : allCount[i] ? all[i] / allCount[i] : 50));
}

function crowd(person, { people }, rng) {
  if (person.memory.ratings.every(rating => rating === null)) return { pick: anyTower(rng) };
  return { pick: best(predict(person, people), rng) };
}

// Bandit: Gaussian exploration around the crowd's predictions, in the style of Thompson sampling.
// Draw a guess per tower from a bell curve and offer the best guess.
// The crowd sets the centre of each curve. Few recent visits make the curve wide,
// so unknown and long-forgotten towers still get tried.
// It is not a full Thompson sampler: ratings here are exact, so it keeps no posterior over rewards.
// The doubt it models is staleness, not noise.
function gambler(person, { people }, rng) {
  const { ratings, visits } = person.memory;
  if (ratings.every(rating => rating === null)) return { pick: anyTower(rng) };
  const known = predict(person, people);
  const guess = known.map((rating, i) => rating + GAMBLE / Math.sqrt(visits[i] + 0.25) * gauss(rng));
  const pick = best(guess, rng);
  return { pick, explore: known[pick] < Math.max(...known) };
}

// Each era carries the text of its info panel:
// what the algorithm does, when it is the best choice, when it is the worst, and its main flaw in practice.
export const ERAS = [
  { id: 'popular', algorithm: 'Popularity', title: 'The era of the popular', offer: popular,
    detail: 'Every person is offered the job that most people took lately, whatever that person wants.',
    best: 'You know nothing about a person. Shops use it for new visitors and trending lists.',
    worst: 'Tastes differ a lot. Everyone gets the same offer, made for someone else.',
    flaw: 'It feeds itself. A shown offer gets hires, and hires get it shown again.' },
  { id: 'type', algorithm: 'Content-based filtering', title: 'The era of the type', offer: type,
    detail: 'Each person is offered the job most like the jobs that person already took.',
    best: 'Offers have good descriptions. It needs no other people, so it suits new or rare offers.',
    worst: 'History does not show taste. Here the first random job decides every later offer.',
    flaw: 'It reads "took it" as "liked it" and never offers anything new. People stay in a bubble.' },
  { id: 'crowd', algorithm: 'Collaborative filtering', title: 'The era of the crowd', offer: crowd,
    detail: 'Each person is offered the job that people with similar ratings liked most.',
    best: 'Many people leave ratings. It needs no offer descriptions, so large shops run on it.',
    worst: 'A person or an offer is new. With no ratings, the first offer is a guess.',
    flaw: 'Ratings go out of date. Change a job offer and its old fans still come for a while.' },
  { id: 'gambler', algorithm: 'Bandit', title: 'The era of the gambler', offer: gambler,
    detail: 'Each person mostly gets the crowd\'s best guess, and sometimes an untested job to learn from.',
    best: 'Things change often: new offers, short promos, moving tastes. It keeps testing, so it adapts.',
    worst: 'The best offer is known and stable. Then every test costs happiness and finds nothing.',
    flaw: 'Each test gives a real person a worse job. Too few miss a change. Too many waste people.' },
];
