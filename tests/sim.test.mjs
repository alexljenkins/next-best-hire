import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ERAS, learn, newMemory, overlap, predict } from '../public/algos.mjs';
import { ERA_SECONDS, VIP, VIP_SECONDS, createSim, randomTaste, setTrait, shiftTaste } from '../public/sim.mjs';

const sum = mix => mix[0] + mix[1] + mix[2];
const rngFrom = values => { let i = 0; return () => values[i++ % values.length]; };
const eraIndex = id => ERAS.findIndex(era => era.id === id);

// Runs 1 era from a cold start and returns what happened in its last 20 seconds.
function runEra(id, { seconds = 60, seed = 3, before = () => {} } = {}) {
  const sim = createSim({ seed });
  sim.setEra(eraIndex(id));
  before(sim);
  const hires = [0, 0, 0];
  let happy = 0, explored = 0, offers = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    sim.eraTime = 1; // hold the era
    sim.step(1 / 60);
    const late = frame >= (seconds - 20) * 60;
    for (const event of sim.events.splice(0)) {
      if (!late) continue;
      if (event.type === 'hire') { hires[event.tower] += 1; happy += event.rating; }
      if (event.type === 'offer') { offers += 1; explored += event.explore ? 1 : 0; }
    }
  }
  const total = sum(hires);
  return { sim, happy: happy / total, topShare: Math.max(...hires) / total, explored: explored / offers };
}

test('happiness is the overlap of taste and mix', () => {
  assert.equal(overlap([60, 30, 10], [100, 0, 0]), 60);
  assert.equal(overlap([60, 30, 10], [60, 30, 10]), 100);
  assert.equal(overlap([0, 0, 100], [50, 50, 0]), 0);
});

test('the VIP is fully happy at every tower', () => {
  for (const mix of [[100, 0, 0], [34, 33, 33], [0, 20, 80]]) assert.equal(overlap(VIP.taste, mix), 100);
});

test('linked sliders keep the total at 100 and take equally from the other 2', () => {
  assert.deepEqual(setTrait([100, 0, 0], 1, 40), [60, 40, 0]);
  assert.deepEqual(setTrait([40, 30, 30], 0, 60), [60, 20, 20]);
  assert.deepEqual(setTrait([40, 50, 10], 0, 80), [80, 20, 0]);
  assert.deepEqual(setTrait([60, 20, 20], 0, 20), [20, 40, 40]);
  assert.deepEqual(setTrait([10, 45, 45], 0, 150), [100, 0, 0]);
  let mix = [100, 0, 0];
  for (let i = 0; i < 300; i++) {
    mix = setTrait(mix, i % 3, (i * 37) % 101);
    assert.equal(sum(mix), 100);
    assert.ok(mix.every(value => value >= 0 && Number.isInteger(value)));
  }
});

test('taste stays 3 whole numbers that sum to 100', () => {
  const sim = createSim({ seed: 11 });
  for (let i = 0; i < 500; i++) {
    const taste = randomTaste(Math.random);
    const before = [...taste], points = 10 + (i % 11);
    shiftTaste(taste, points, Math.random);
    assert.equal(sum(taste), 100);
    assert.ok(taste.every(value => value >= 0 && Number.isInteger(value)));
    assert.equal(taste.reduce((moved, value, k) => moved + Math.abs(value - before[k]), 0), points * 2);
  }
  for (let frame = 0; frame < 40 * 60; frame++) sim.step(1 / 60);
  for (const person of sim.people) assert.equal(sum(person.taste), 100);
});

test('the same seed replays the same world', () => {
  const [a, b] = [createSim({ seed: 5 }), createSim({ seed: 5 })];
  for (let frame = 0; frame < 20 * 60; frame++) { a.step(1 / 60); b.step(1 / 60); }
  assert.deepEqual(a.scores(), b.scores());
  assert.deepEqual(a.people.map(person => person.taste), b.people.map(person => person.taste));
});

test('popularity: 1 tower takes almost every hire and happiness stays low', () => {
  const { topShare, happy } = runEra('popular');
  assert.ok(topShare > 0.9, `top share ${topShare}`);
  assert.ok(happy < 45, `happy ${happy}`);
});

test('content-based: people return to the tower of their first job', () => {
  const { sim, topShare, happy } = runEra('type');
  assert.ok(topShare < 0.5, `top share ${topShare}`);
  assert.ok(happy < 45, `happy ${happy}`);
  const loyal = sim.people.filter(person => person.jobs.length > 1 && person.jobs.every(job => job.tower === person.jobs[0].tower));
  assert.ok(loyal.length > sim.people.length * 0.6, `loyal ${loyal.length}`);
});

test('content-based: an offer follows the mix of the last job, not the rating', () => {
  const person = { memory: newMemory() };
  const towers = [{ mix: [100, 0, 0] }, { mix: [0, 100, 0] }, { mix: [0, 0, 100] }];
  learn(person.memory, 1, towers[1].mix, 3);
  assert.equal(ERAS[eraIndex('type')].offer(person, { towers }, Math.random).pick, 1);
});

test('collaborative filtering: a prediction comes from people who rated alike', () => {
  const rated = ratings => ({ memory: { ...newMemory(), ratings } });
  const me = rated([80, null, null]);
  const people = [me, rated([78, 10, null]), rated([82, 14, null]), rated([5, 90, null]), rated([8, 95, null])];
  const predicted = predict(me, people);
  assert.equal(predicted[0], 80);
  assert.ok(predicted[1] < 20, `tower 1 ${predicted[1]}`);
  assert.equal(predicted[2], 50);
});

test('collaborative filtering beats the first 2 eras', () => {
  const { happy } = runEra('crowd');
  assert.ok(happy > 55, `happy ${happy}`);
});

test('the bandit explores, and still ends near the crowd', () => {
  const { happy, explored } = runEra('gambler');
  assert.ok(explored > 0.04 && explored < 0.3, `explored ${explored}`);
  assert.ok(happy > 52, `happy ${happy}`);
});

test('a person dropped on a tower is hired there and the algorithm learns it', () => {
  const sim = createSim({ seed: 2 });
  const person = sim.people[0];
  sim.grab(person);
  person.x = sim.towers[2].x + 10;
  person.y = sim.towers[2].y;
  sim.drop(person);
  for (let frame = 0; frame < 60; frame++) sim.step(1 / 60);
  assert.equal(person.jobs[0].tower, 2);
  assert.equal(person.memory.ratings[2], person.jobs[0].rating);
  assert.deepEqual(person.jobs[0].mix, sim.towers[2].mix, 'a job keeps the mix it had');
});

test('an era change clears what the algorithm knows and keeps what people feel', () => {
  const sim = createSim({ seed: 4 });
  for (let frame = 0; frame < 30 * 60; frame++) sim.step(1 / 60);
  const before = sim.scores().happy;
  sim.setEra(2);
  assert.ok(sim.people.every(person => person.memory.profile === null && person.offer === null));
  assert.ok(sim.people.every(person => person.state !== 'seek' && person.state !== 'crowd'), 'no old offer is pending');
  assert.equal(sim.scores().happy, before);
});

test('the best possible mark follows the towers as they stand now', () => {
  const sim = createSim({ seed: 8 });
  const pay = sim.people.reduce((total, person) => total + person.taste[0], 0) / sim.people.length;
  assert.ok(sim.scores().best > pay + 10);
  sim.setMix(1, 0, 100);
  sim.setMix(2, 0, 100);
  assert.equal(sim.scores().best, pay);
});

test('eras advance by themselves and the VIP arrives on time', () => {
  const sim = createSim({ seed: 6 });
  const run = seconds => { for (let frame = 0; frame < seconds * 60; frame++) sim.step(1 / 60); };
  run(ERA_SECONDS + 1);
  assert.equal(sim.era, 1);
  run(VIP_SECONDS - ERA_SECONDS - 2);
  assert.equal(sim.vip, null);
  run(2);
  assert.equal(sim.vip.name, 'Alex Jenkins');
});

test('the 3 tower stats add up to the main score', () => {
  const sim = createSim({ seed: 12 });
  for (let frame = 0; frame < 30 * 60; frame++) sim.step(1 / 60);
  const { happy, towers } = sim.scores();
  const people = towers.reduce((total, tower) => total + tower.people, 0);
  const sum = towers.reduce((total, tower) => total + tower.people * tower.happy, 0);
  assert.equal(people, sim.people.filter(person => person.happy !== null).length);
  assert.ok(Math.abs(sum / people - happy) < 1e-9);
});
