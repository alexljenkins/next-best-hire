// The loop, the pointer and the header. The simulation lives in sim.mjs, the drawing in render.mjs.

import { ERAS, TRAITS } from './algos.mjs';
import { createRenderer, mood } from './render.mjs';
import { ERA_SECONDS, VIP_SECONDS, createSim } from './sim.mjs';

const STEP = 1 / 60;
const $ = id => document.getElementById(id);
const stage = $('stage');

const given = new URLSearchParams(location.search).get('seed');
const seed = given === null ? Math.floor(Math.random() * 2 ** 31) : Number(given) || 0;
const sim = createSim({
  seed,
  width: innerWidth,
  height: innerHeight,
  count: Math.max(140, Math.min(400, Math.round(innerWidth * innerHeight / 3200))),
});
window.sim = sim; // open the console and look around
const renderer = createRenderer($('trails'), stage);
renderer.resize(innerWidth, innerHeight);

const ui = { hover: null, selected: null, held: null, hotTower: -1 };
const pointer = { x: 0, y: 0 };
let pending = null; // a press on a person that is not yet a click or a drag
let finger = null; // the pointer that pressed first. Other fingers are ignored until it lifts
let openTower = -1;
let shownEra = -1;
let announcing = false; // a new era waits for a click
const shown = { happy: 0, best: 0 };

// --- Header ---

$('pips').innerHTML = ERAS.map(era => `<button type="button" aria-label="${era.title}"><i></i></button>`).join('');
const pips = [...$('pips').children];
pips.forEach((pip, i) => pip.addEventListener('click', () => {
  sim.setEra(i);
  shownEra = -1; // the current era restarts, so announce it again
}));

// --- Info panel: what the algorithm does, when it is best, when it is worst, and its flaw ---

const FACTS = [['detail', 'How it works'], ['best', 'Best when'], ['worst', 'Worst when'], ['flaw', 'Watch out']];
$('facts').innerHTML = FACTS.map(([, label]) => `<div><dt>${label}</dt><dd></dd></div>`).join('');
const facts = [...$('facts').querySelectorAll('dd')];
$('about').open = innerWidth >= 900; // a narrow screen has no room, so the panel starts closed there

function restart(block, name) {
  block.classList.remove(name);
  void block.offsetWidth; // restart the animation
  block.classList.add(name);
}

// A new era: the market dims and waits for a click, while the centre says which algorithm now runs it.
function showEra() {
  const era = ERAS[sim.era], count = `Era ${sim.era + 1} of ${ERAS.length}`;
  $('kicker').textContent = count;
  $('title').textContent = era.title;
  $('algorithm').textContent = era.algorithm;
  facts.forEach((fact, i) => { fact.textContent = era[FACTS[i][0]]; });
  $('announceKicker').textContent = count;
  $('announceTitle').textContent = era.title;
  $('announceAlgorithm').textContent = era.algorithm;
  $('announceDetail').textContent = era.detail;
  closeOffer();
  announcing = true;
  restart(document.body, 'announcing');
  shownEra = sim.era;
}

function endAnnounce() {
  if (!announcing) return;
  announcing = false;
  document.body.classList.remove('announcing');
  restart($('title').parentElement, 'swap');
}

$('announce').addEventListener('click', endAnnounce);

function drawHeader(dt, scores) {
  if (shownEra !== sim.era) showEra();
  pips.forEach((pip, i) => { pip.firstChild.style.width = i === sim.era ? `${sim.eraTime / ERA_SECONDS * 100}%` : '0'; });

  const ease = Math.min(1, dt * 3);
  shown.happy += (scores.happy - shown.happy) * ease;
  shown.best += (scores.best - shown.best) * ease;
  $('happy').textContent = Math.round(shown.happy);
  $('fill').style.width = `${shown.happy}%`;
  $('best').style.left = `${shown.best}%`;
  $('bestValue').textContent = Math.round(shown.best);

  const left = Math.max(0, Math.ceil(VIP_SECONDS - sim.time));
  $('vipText').textContent = sim.vip ? 'VIP in the market' : `VIP in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('vip').classList.toggle('here', Boolean(sim.vip));
}

// --- Job offer: 3 linked sliders ---

const classes = TRAITS.map(trait => trait.toLowerCase());
$('sliders').innerHTML = TRAITS.map((trait, i) => `
  <label class="row ${classes[i]}"><span>${trait}</span>
    <input type="range" min="0" max="100" step="1" aria-label="${trait}"><output></output>
  </label>`).join('');
const sliders = [...$('sliders').querySelectorAll('input')];

function showMix() {
  sim.towers[openTower].mix.forEach((value, i) => {
    sliders[i].value = value;
    sliders[i].style.setProperty('--at', `${value}%`);
    sliders[i].nextElementSibling.textContent = value;
  });
}

sliders.forEach((slider, i) => slider.addEventListener('input', () => {
  sim.setMix(openTower, i, Number(slider.value));
  showMix();
}));

function openOffer(index) {
  openTower = index;
  select(null);
  showMix();
  $('offer').hidden = false;
  const tower = sim.towers[index], panel = $('offer');
  const side = tower.x + tower.radius + 28 + panel.offsetWidth < innerWidth - 8
    ? tower.x + tower.radius + 28
    : tower.x - tower.radius - 28 - panel.offsetWidth;
  place(panel, side, tower.y - panel.offsetHeight / 2);
}

function closeOffer() {
  openTower = -1;
  $('offer').hidden = true;
}

$('offer').addEventListener('submit', event => {
  event.preventDefault();
  closeOffer();
});

function place(panel, x, y) {
  const left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, x));
  const top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, y));
  panel.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

// --- Profile ---

$('wants').innerHTML = TRAITS.map((trait, i) => `
  <div class="row ${classes[i]}"><span>${trait}</span><div class="meter"><i></i></div><b></b></div>`).join('');
const wants = [...$('wants').children];
const STATUS = { roam: 'looking for a job', back: 'back in the market', seek: 'on the way to an offer', crowd: 'applying', job: 'in a job', held: 'in your hand' };
let profileText = '';

// A past job, drawn like its ring: 1 arc per trait, with the mood it left in the middle.
function jobRing(job) {
  let from = 0;
  const arcs = job.mix.map((value, i) => {
    const arc = value && `<circle class="${classes[i]}" cx="18" cy="18" r="15" pathLength="100"
      stroke-dasharray="${Math.max(0.5, value - 1.5)} 100" stroke-dashoffset="${-from}"/>`;
    from += value;
    return arc || '';
  }).join('');
  const label = TRAITS.map((trait, i) => `${trait} ${job.mix[i]}`).join(', ');
  return `<figure><svg viewBox="0 0 36 36" role="img" aria-label="${label}">${arcs}</svg>
    <span>${mood(job.rating)}</span><figcaption>${job.rating}%</figcaption></figure>`;
}

function select(person) {
  ui.selected = person;
  sim.pinned = person;
  $('profile').hidden = !person;
}

function drawProfile() {
  const person = ui.selected;
  if (!person) return;
  const isVip = person === sim.vip, panel = $('profile');
  const rating = isVip ? '∞' : person.happy === null ? '–' : `${person.happy}%`;
  const note = isVip ? 'must hire' : person.happy === null ? 'no job yet' : `last job ${mood(person.happy)}`;
  const status = isVip ? 'wanted by every tower' : person.explore && person.state === 'seek' ? 'trying something new' : STATUS[person.state];
  const jobs = isVip ? '' : person.jobs.map(jobRing).join('');
  const text = [person.name, rating, note, status, jobs, person.taste].join('|');
  if (text !== profileText) {
    profileText = text;
    panel.classList.toggle('gold', isVip);
    $('name').textContent = person.name;
    $('status').textContent = status;
    $('rating').textContent = rating;
    $('ratingNote').textContent = note;
    $('jobs').innerHTML = jobs && `<p class="kicker">Last jobs</p>${jobs}`;
    wants.forEach((row, i) => {
      row.querySelector('i').style.width = `${person.taste[i]}%`;
      row.lastChild.textContent = person.taste[i];
    });
  }
  const gap = isVip ? 30 : 18;
  const x = person.x + gap + panel.offsetWidth < innerWidth - 8 ? person.x + gap : person.x - gap - panel.offsetWidth;
  place(panel, x, person.y + gap);
}

// --- Pointer: click a ring, click a light, drag a light ---

function towerAt(x, y) {
  return sim.towers.findIndex(tower => Math.hypot(x - tower.x, y - tower.y) < tower.radius + 8);
}

function personAt(x, y) {
  if (sim.vip && Math.hypot(x - sim.vip.x, y - sim.vip.y) < 30 * sim.unit) return sim.vip;
  let nearest = null, reach = 18;
  for (const person of sim.people) {
    if (person.state === 'job') continue;
    const distance = Math.hypot(x - person.x, y - person.y);
    if (distance < reach) { nearest = person; reach = distance; }
  }
  return nearest;
}

function point(event) {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
}

stage.addEventListener('pointerdown', event => {
  if (finger !== null) return;
  finger = event.pointerId;
  point(event);
  closeOffer();
  stage.setPointerCapture(event.pointerId);
  const tower = towerAt(pointer.x, pointer.y);
  if (tower >= 0) return openOffer(tower);
  const person = personAt(pointer.x, pointer.y);
  pending = person && { person, x: pointer.x, y: pointer.y };
  if (!person) select(null);
});

stage.addEventListener('pointermove', event => {
  if (finger !== null && event.pointerId !== finger) return;
  point(event);
  const slop = event.pointerType === 'touch' ? 12 : 5; // a finger wobbles more than a mouse
  if (pending && !ui.held && pending.person !== sim.vip
    && Math.hypot(pointer.x - pending.x, pointer.y - pending.y) > slop) {
    ui.held = pending.person;
    sim.grab(ui.held);
  }
  if (ui.held) return;
  ui.hotTower = towerAt(pointer.x, pointer.y);
  ui.hover = ui.hotTower < 0 ? personAt(pointer.x, pointer.y) : null;
  stage.style.cursor = ui.hotTower >= 0 ? 'pointer' : ui.hover === sim.vip && ui.hover ? 'pointer' : ui.hover ? 'grab' : 'default';
});

function release(event, clicked) {
  if (event.pointerId !== finger) return;
  finger = null;
  point(event);
  if (ui.held) {
    ui.held.x = pointer.x;
    ui.held.y = pointer.y;
    sim.drop(ui.held);
    ui.held = null;
  } else if (pending && clicked) {
    select(pending.person);
  }
  pending = null;
  stage.style.cursor = 'default';
}

stage.addEventListener('pointerup', event => release(event, true));
stage.addEventListener('pointercancel', event => release(event, false));
stage.addEventListener('pointerleave', () => { ui.hover = null; ui.hotTower = -1; });

addEventListener('keydown', event => {
  if (announcing && ['Enter', ' ', 'Escape'].includes(event.key)) return endAnnounce();
  if (event.key === 'Escape') { closeOffer(); select(null); }
  if (event.target.matches('input')) return;
  if (event.key === 'ArrowRight') sim.setEra(sim.era + 1);
  if (event.key === 'ArrowLeft') sim.setEra(sim.era - 1);
});

addEventListener('resize', () => {
  sim.resize(innerWidth, innerHeight);
  renderer.resize(innerWidth, innerHeight);
  closeOffer();
  placeTips();
});

// --- Hints: 3 soft notes outside the triangle, 1 at a time, the first time era 1 runs ---

const TIPS = [[1.5, 9.5], [10.5, 18.5], [19.5, 27.5]]; // the seconds each hint shows
const tips = TIPS.map((_, i) => $(`tip${i}`));

function placeTips() {
  const [top, , right] = sim.towers, { plaza, unit } = sim;
  const midX = (top.x + right.x) / 2, midY = (top.y + right.y) / 2;
  const out = 64 * unit / Math.hypot(midX - plaza.x, midY - plaza.y);
  const spots = [
    [midX + (midX - plaza.x) * out, midY + (midY - plaza.y) * out], // outside the right edge
    [top.x + top.radius + 58 * unit, top.y], // beside the top ring
    [plaza.x, right.y + 30 * unit], // under the bottom edge
  ];
  tips.forEach((tip, i) => {
    tip.style.setProperty('--x', `${Math.round(spots[i][0])}px`);
    tip.style.setProperty('--y', `${Math.round(spots[i][1])}px`);
  });
}

function drawTips() {
  const first = !announcing && sim.era === 0;
  tips.forEach((tip, i) => tip.classList.toggle('on', first && sim.time >= TIPS[i][0] && sim.time < TIPS[i][1]));
}

placeTips();

// --- Loop: fixed simulation steps, 1 draw per frame ---

let last = performance.now(), bank = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!announcing) {
    bank += dt;
    while (bank >= STEP) {
      if (ui.held) { ui.held.x = pointer.x; ui.held.y = pointer.y; }
      sim.step(STEP);
      bank -= STEP;
    }
  }
  if (ui.held) stage.style.cursor = 'grabbing';
  const scores = sim.scores();
  renderer.draw(sim, ui, dt, scores.towers);
  drawHeader(dt, scores);
  drawProfile();
  drawTips();
  requestAnimationFrame(frame);
}

showEra();
requestAnimationFrame(frame);
