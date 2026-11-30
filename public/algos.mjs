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

const share = scores => {
  const total = scores[0] + scores[1] + scores[2];
  return total > 0 ? scores.map(score => score / total) : [1 / 3, 1 / 3, 1 / 3];
};
const sharpen = scores => share(scores.map(score => Math.max(score, 0) ** 3));
const anyTower = rng => Math.floor(rng() * 3);

function best(scores, rng) {
  const top = Math.max(...scores);
  const ties = [0, 1, 2].filter(i => scores[i] === top);
  return ties[Math.floor(rng() * ties.length)];
}

function sample(weights, rng) {
  const roll = rng();
  return roll < weights[0] ? 0 : roll < weights[0] + weights[1] ? 1 : 2;
}

function gauss(rng) {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

// Popularity: offer what most people chose lately. It ignores the person.
function popular(_person, { towers }, rng) {
  const weights = share(towers.map(tower => (tower.heat + POPULAR_START) ** POPULAR_POWER));
  return { pick: sample(weights, rng), weights };
}

// Content-based, implicit feedback: a job taken counts as a job liked.
// It reads the towers' mixes, and it never asks whether the person was happy.
function type(person, { towers }, rng) {
  const { profile } = person.memory;
  if (!profile) return { pick: anyTower(rng), weights: null };
  const alike = towers.map(tower => overlap(profile, tower.mix));
  return { pick: best(alike, rng), weights: sharpen(alike) };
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
  if (person.memory.ratings.every(rating => rating === null)) return { pick: anyTower(rng), weights: null };
  const predicted = predict(person, people);
  return { pick: best(predicted, rng), weights: sharpen(predicted) };
}

// Thompson sampling on top of the crowd: draw a guess per tower, offer the best guess.
// The crowd sets the centre of each guess. Few own visits make the guess wide,
// so unknown and long-forgotten towers still get tried.
function gambler(person, { people }, rng) {
  const { ratings, visits } = person.memory;
  if (ratings.every(rating => rating === null)) return { pick: anyTower(rng), weights: null };
  const known = predict(person, people);
  const guess = known.map((rating, i) => rating + GAMBLE / Math.sqrt(visits[i] + 0.25) * gauss(rng));
  const pick = best(guess, rng);
  return { pick, weights: sharpen(known), explore: known[pick] < Math.max(...known) };
}

export const ERAS = [
  { id: 'popular', algorithm: 'Popularity', title: 'The era of the popular',
    line: 'Everyone is offered what everyone else already chose.', offer: popular },
  { id: 'type', algorithm: 'Content-based filtering', title: 'The era of the type',
    line: 'You took a job like this once. Here is another.', offer: type },
  { id: 'crowd', algorithm: 'Collaborative filtering', title: 'The era of the crowd',
    line: 'People like you were happy here.', offer: crowd },
  { id: 'gambler', algorithm: 'Bandit', title: 'The era of the gambler',
    line: 'Try the unknown. Keep what works.', offer: gambler },
];
