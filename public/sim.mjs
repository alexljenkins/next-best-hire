// The world: people, towers, taste changes and scores.
// It has no drawing code and no clock of its own, so a seed replays it exactly.

import { ERAS, learn, newMemory, overlap } from './algos.mjs';

export const ERA_SECONDS = 36;
export const VIP_SECONDS = 90;
export const VIP = { name: 'Alex Jenkins', taste: [100, 100, 100] };

const JOB_SECONDS = 4.5;
const HEAT_SECONDS = 12; // how long a hire keeps a tower popular
const DRIFT_RAMP = 0.02; // the drift chance grows this much per second
const TURNOVER_SECONDS = 1.5; // 1 person is replaced this often
const ROAM_SPEED = 34;
const SEEK_SPEED = 250;

const FIRST = ['Ada', 'Amara', 'Arjun', 'Bea', 'Carlos', 'Chen', 'Dara', 'Elif', 'Emeka', 'Farah', 'Finn',
  'Grace', 'Hana', 'Idris', 'Ines', 'Jonas', 'Kai', 'Lena', 'Leo', 'Maya', 'Mei', 'Nia', 'Noor', 'Omar',
  'Priya', 'Quinn', 'Rosa', 'Sam', 'Sofia', 'Tariq', 'Uma', 'Vera', 'Wren', 'Yara', 'Yuki', 'Zane'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Most people care mainly about 1 or 2 traits. A few want a balance.
export function randomTaste(rng) {
  const raw = [0, 1, 2].map(() => (-Math.log(1 - rng())) ** 1.8);
  const total = raw[0] + raw[1] + raw[2];
  const taste = raw.map(value => Math.floor(value / total * 100));
  taste[raw.indexOf(Math.max(...raw))] += 100 - taste[0] - taste[1] - taste[2];
  return taste;
}

// Move points to 1 trait from the other 2. The total stays 100.
export function shiftTaste(taste, points, rng) {
  const open = [0, 1, 2].filter(i => taste[i] + points <= 100);
  const to = open[Math.floor(rng() * open.length)];
  const from = [0, 1, 2].filter(i => i !== to);
  if (rng() < 0.5) from.reverse();
  let left = points;
  for (const i of from) {
    const take = Math.min(left, taste[i]);
    taste[i] -= take;
    left -= take;
  }
  taste[to] += points;
}

// Linked sliders: a trait that goes up takes equally from the other 2.
export function setTrait(mix, trait, value) {
  const target = Math.max(0, Math.min(100, Math.round(value)));
  const [a, b] = [0, 1, 2].filter(i => i !== trait);
  const rest = 100 - target;
  const change = (mix[a] + mix[b] - rest) / 2;
  const next = [0, 0, 0];
  next[trait] = target;
  next[a] = Math.max(0, Math.min(rest, Math.round(mix[a] - change)));
  next[b] = rest - next[a];
  return next;
}

export function createSim({ seed = 7, count = 260, width = 1280, height = 720 } = {}) {
  const rng = mulberry32(seed);
  const between = (low, high) => low + rng() * (high - low);

  const sim = {
    time: 0, era: 0, eraTime: 0, width, height, unit: 1,
    towers: [[100, 0, 0], [0, 100, 0], [0, 0, 100]].map(mix => ({ mix, heat: 0, x: 0, y: 0, radius: 0, pulse: 0 })),
    people: [], vip: null, events: [], plaza: { x: 0, y: 0, radius: 0 }, pinned: null,
    step, setEra, setMix, grab, drop, scores, resize,
  };
  let turnover = 0;

  layout();
  for (let i = 0; i < count; i++) sim.people.push(spawn({ id: i }));
  return sim;

  // The towers stand on a triangle around the plaza, where people look for work.
  function layout() {
    const { width: w, height: h } = sim;
    sim.unit = Math.max(0.55, Math.min(w, h) / 760);
    const reachX = Math.min(w * 0.38, h * 0.42) * 0.866, reachY = Math.min(h * 0.33, w * 0.62);
    const spots = [[0, -1], [-1, 0.5], [1, 0.5]];
    sim.plaza = { x: w / 2, y: h * 0.56, radius: Math.min(reachX, reachY) * 0.42 };
    sim.towers.forEach((tower, i) => {
      tower.x = sim.plaza.x + spots[i][0] * reachX;
      tower.y = sim.plaza.y + spots[i][1] * reachY;
      tower.radius = 44 * sim.unit;
    });
  }

  function resize(nextWidth, nextHeight) {
    const sx = nextWidth / sim.width, sy = nextHeight / sim.height;
    sim.width = nextWidth;
    sim.height = nextHeight;
    layout();
    for (const body of [...sim.people, sim.vip]) {
      if (!body) continue;
      body.x *= sx;
      body.y *= sy;
    }
    for (const person of sim.people) {
      person.homeX *= sx;
      person.homeY *= sy;
    }
  }

  function spawn(person) {
    const angle = between(0, Math.PI * 2), reach = Math.sqrt(rng()) * sim.plaza.radius;
    return Object.assign(person, {
      name: `${FIRST[Math.floor(rng() * FIRST.length)]} ${String.fromCharCode(65 + Math.floor(rng() * 26))}.`,
      taste: randomTaste(rng),
      x: sim.plaza.x + Math.cos(angle) * reach, y: sim.plaza.y + Math.sin(angle) * reach, homeX: 0, homeY: 0,
      vx: 0, vy: 0, heading: between(0, Math.PI * 2), orbit: between(0, Math.PI * 2), spread: rng(),
      state: 'roam', timer: between(0.3, 3.5), tower: -1,
      memory: newMemory(), offer: null, explore: false,
      happy: null, jobs: [], drift: 0, age: 0,
    });
  }

  function setEra(index) {
    sim.era = (index + ERAS.length) % ERAS.length;
    sim.eraTime = 0;
    for (const tower of sim.towers) tower.heat = 0;
    for (const person of sim.people) {
      person.memory = newMemory();
      person.offer = null;
      person.explore = false;
      // An offer from the old algorithm must not teach the new one.
      if (person.state === 'seek' || person.state === 'crowd') {
        person.state = 'roam';
        person.timer = between(0.3, 2.6);
      }
    }
    emit({ type: 'era', era: sim.era });
  }

  function setMix(tower, trait, value) {
    sim.towers[tower].mix = setTrait(sim.towers[tower].mix, trait, value);
  }

  function emit(event) {
    sim.events.push(event);
    if (sim.events.length > 400) sim.events.shift();
  }

  function grab(person) {
    person.state = 'held';
    person.vx = person.vy = 0;
  }

  // A person dropped on a tower applies there. The algorithm sees a real application.
  function drop(person) {
    const near = sim.towers.findIndex(tower => Math.hypot(person.x - tower.x, person.y - tower.y) < tower.radius * 2.2);
    if (near < 0) {
      person.state = 'roam';
      person.timer = between(1, 2.6);
    } else {
      person.state = 'crowd';
      person.tower = near;
      person.timer = 0.35;
      person.orbit = Math.atan2(person.y - sim.towers[near].y, person.x - sim.towers[near].x);
    }
  }

  function hire(person) {
    const tower = sim.towers[person.tower];
    const rating = overlap(person.taste, tower.mix);
    person.happy = rating;
    person.jobs = [{ tower: person.tower, rating, mix: [...tower.mix] }, ...person.jobs].slice(0, 3);
    learn(person.memory, person.tower, tower.mix, rating);
    tower.heat += 1;
    tower.pulse = 1;
    person.state = 'job';
    person.orbit = between(0, Math.PI * 2);
    person.timer = JOB_SECONDS + between(-0.6, 0.6);
    emit({ type: 'hire', person, tower: person.tower, rating });
  }

  // After a job a person walks back to the plaza, with a slightly different taste.
  function leave(person) {
    shiftTaste(person.taste, 10 + Math.floor(rng() * 11), rng);
    const angle = between(0, Math.PI * 2), reach = Math.sqrt(rng()) * sim.plaza.radius * 0.8;
    person.homeX = sim.plaza.x + Math.cos(angle) * reach;
    person.homeY = sim.plaza.y + Math.sin(angle) * reach;
    person.state = 'back';
  }

  function steer(body, towardX, towardY, speed, grip, dt) {
    const dx = towardX - body.x, dy = towardY - body.y, distance = Math.hypot(dx, dy) || 1;
    const blend = Math.min(1, grip * dt);
    body.vx += (dx / distance * speed - body.vx) * blend;
    body.vy += (dy / distance * speed - body.vy) * blend;
    return distance;
  }

  function wander(body, speed, dt) {
    body.heading += between(-1, 1) * 3.2 * dt;
    const dx = sim.plaza.x - body.x, dy = sim.plaza.y - body.y;
    if (Math.hypot(dx, dy) > sim.plaza.radius) {
      const home = Math.atan2(dy, dx);
      body.heading += Math.sin(home - body.heading) * 2.4 * dt;
    }
    const blend = Math.min(1, 1.6 * dt);
    body.vx += (Math.cos(body.heading) * speed - body.vx) * blend;
    body.vy += (Math.sin(body.heading) * speed - body.vy) * blend;
  }

  // People keep a respectful distance from the VIP.
  function giveWay(person, dt) {
    const dx = person.x - sim.vip.x, dy = person.y - sim.vip.y, distance = Math.hypot(dx, dy) || 1;
    const room = 58 * sim.unit;
    if (distance >= room) return;
    const push = (room - distance) * 9 * dt / distance;
    person.x += dx * push;
    person.y += dy * push;
  }

  function orbit(person, tower, reach, spin, dt) {
    person.orbit += spin * dt;
    const blend = Math.min(1, 7 * dt);
    person.x += (tower.x + Math.cos(person.orbit) * reach - person.x) * blend;
    person.y += (tower.y + Math.sin(person.orbit) * reach - person.y) * blend;
    person.vx = person.vy = 0;
  }

  function step(dt) {
    sim.time += dt;
    sim.eraTime += dt;
    if (sim.eraTime >= ERA_SECONDS) setEra(sim.era + 1);
    const fade = Math.exp(-dt / HEAT_SECONDS);
    for (const tower of sim.towers) {
      tower.heat *= fade;
      tower.pulse = Math.max(0, tower.pulse - dt * 2.5);
    }

    for (const person of sim.people) {
      person.age += dt;
      person.drift = Math.min(0.99, person.drift + DRIFT_RAMP * dt);
      if (rng() < person.drift * dt) {
        shiftTaste(person.taste, 1, rng);
        person.drift = 0;
      }
      if (person.state === 'held') continue;
      person.timer -= dt;
      const tower = sim.towers[person.tower];

      if (person.state === 'roam') {
        wander(person, ROAM_SPEED * sim.unit, dt);
        if (person.timer <= 0) {
          const offer = ERAS[sim.era].offer(person, sim, rng);
          person.tower = offer.pick;
          person.offer = [...sim.towers[offer.pick].mix];
          person.explore = Boolean(offer.explore);
          person.state = 'seek';
          emit({ type: 'offer', person, tower: offer.pick, explore: person.explore });
        }
      } else if (person.state === 'back') {
        if (steer(person, person.homeX, person.homeY, SEEK_SPEED * sim.unit, 3.2, dt) < 24 * sim.unit) {
          person.state = 'roam';
          person.heading = Math.atan2(person.vy, person.vx);
          person.vx *= 0.35;
          person.vy *= 0.35;
          person.timer = between(1, 2.6);
        }
      } else if (person.state === 'seek') {
        const reach = tower.radius + (14 + person.spread * 26) * sim.unit;
        if (steer(person, tower.x, tower.y, SEEK_SPEED * sim.unit, 3.2, dt) < reach) {
          person.state = 'crowd';
          person.timer = between(0.7, 1.9);
          person.orbit = Math.atan2(person.y - tower.y, person.x - tower.x);
        }
      } else if (person.state === 'crowd') {
        orbit(person, tower, tower.radius + (14 + person.spread * 26) * sim.unit, 1.1, dt);
        if (person.timer <= 0) hire(person);
      } else if (person.state === 'job') {
        orbit(person, tower, tower.radius * (0.2 + person.spread * 0.55), -0.5, dt);
        if (person.timer <= 0) leave(person);
      }
      person.x += person.vx * dt;
      person.y += person.vy * dt;
      if (sim.vip && person.state !== 'crowd' && person.state !== 'job') giveWay(person, dt);
    }

    turnover += dt;
    if (turnover >= TURNOVER_SECONDS) {
      turnover = 0;
      const idle = sim.people.filter(person => person.state === 'roam' && person !== sim.pinned);
      if (idle.length) spawn(idle[Math.floor(rng() * idle.length)]);
    }

    if (!sim.vip && sim.time >= VIP_SECONDS) {
      sim.vip = { ...VIP, x: sim.plaza.x, y: sim.plaza.y, vx: 0, vy: 0, heading: between(0, Math.PI * 2), age: 0 };
      emit({ type: 'vip' });
    }
    if (sim.vip) {
      sim.vip.age += dt;
      wander(sim.vip, ROAM_SPEED * 0.6 * sim.unit, dt);
      sim.vip.x += sim.vip.vx * dt;
      sim.vip.y += sim.vip.vy * dt;
    }
  }

  // Happiness is each person's last job. Best is every person at their top tower, as tastes and towers stand now.
  // Each tower counts the people whose last job was there, so the 3 towers add up to the main score.
  function scores() {
    let happy = 0, hired = 0, best = 0;
    const towers = sim.towers.map(() => ({ people: 0, happy: 0 }));
    for (const person of sim.people) {
      best += Math.max(...sim.towers.map(tower => overlap(person.taste, tower.mix)));
      if (person.happy === null) continue;
      happy += person.happy;
      hired += 1;
      const last = towers[person.jobs[0].tower];
      last.people += 1;
      last.happy += person.happy;
    }
    for (const tower of towers) tower.happy = tower.people ? tower.happy / tower.people : 0;
    return { happy: hired ? happy / hired : 0, best: best / sim.people.length, towers };
  }
}
