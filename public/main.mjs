// The loop, the pointer and the header. The simulation lives in sim.mjs, the drawing in render.mjs.

import { ERAS, TRAITS } from './algos.mjs';
import { createRenderer, mood } from './render.mjs';
import { ERA_SECONDS, VIP_SECONDS, createSim } from './sim.mjs';

const STEP = 1 / 60;
const ANNOUNCE_SECONDS = 4.5; // a new era holds the market still for this long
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
let announcing = 0; // seconds left of the era announcement
const shown = { happy: 0, best: 0 };

// --- Header ---

$('pips').innerHTML = ERAS.map(era => `<button type="button" aria-label="${era.title}"><i></i></button>`).join('');
const pips = [...$('pips').children];
pips.forEach((pip, i) => pip.addEventListener('click', () => {
  sim.setEra(i);
  shownEra = -1; // the current era restarts, so announce it again
}));

function restart(block, name) {
  block.classList.remove(name);
  void block.offsetWidth; // restart the animation
  block.classList.add(name);
}

// A new era: the market dims and waits while the centre says which algorithm now runs it.
function showEra() {
  const era = ERAS[sim.era], count = `Era ${sim.era + 1} of ${ERAS.length}`;
  $('kicker').textContent = `${count} · ${era.algorithm}`;
  $('title').textContent = era.title;
  $('line').textContent = era.line;
  $('announceKicker').textContent = count;
  $('announceTitle').textContent = era.title;
  $('announceAlgorithm').textContent = era.algorithm;
  $('announceDetail').textContent = era.detail;
  closeOffer();
  announcing = ANNOUNCE_SECONDS;
  restart(document.body, 'announcing');
  shownEra = sim.era;
}

function endAnnounce() {
  if (announcing <= 0) return;
  announcing = 0;
  document.body.classList.remove('announcing');
  restart($('title').parentElement, 'swap');
}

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
  learned();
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

function select(person) {
  ui.selected = person;
  sim.pinned = person;
  $('profile').hidden = !person;
  if (person) learned();
}

function drawProfile() {
  const person = ui.selected;
  if (!person) return;
  const isVip = person === sim.vip, panel = $('profile');
  const rating = isVip ? '∞' : person.happy === null ? '–' : `${person.happy}%`;
  const note = isVip ? 'must hire' : person.happy === null ? 'no job yet' : `last job ${mood(person.happy)}`;
  const status = isVip ? 'wanted by every tower' : person.explore && person.state === 'seek' ? 'trying something new' : STATUS[person.state];
  const jobs = isVip ? '' : person.jobs.slice(1).map(job => `${mood(job.rating)} ${job.rating}%`).join('  ');
  const text = [person.name, rating, note, status, jobs, person.taste].join('|');
  if (text !== profileText) {
    profileText = text;
    panel.classList.toggle('gold', isVip);
    $('name').textContent = person.name;
    $('status').textContent = status;
    $('rating').textContent = rating;
    $('ratingNote').textContent = note;
    $('jobs').textContent = jobs && `earlier  ${jobs}`;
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

function learned() {
  $('hint').classList.add('gone');
}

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
  endAnnounce();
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
    learned();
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
  if (event.key === 'Escape') { endAnnounce(); closeOffer(); select(null); }
  if (event.target.matches('input')) return;
  if (event.key === 'ArrowRight') sim.setEra(sim.era + 1);
  if (event.key === 'ArrowLeft') sim.setEra(sim.era - 1);
});

addEventListener('resize', () => {
  sim.resize(innerWidth, innerHeight);
  renderer.resize(innerWidth, innerHeight);
  closeOffer();
});

// --- Loop: fixed simulation steps, 1 draw per frame ---

let last = performance.now(), bank = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (announcing > 0) {
    if (announcing <= dt) endAnnounce();
    else announcing -= dt;
  } else {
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
  requestAnimationFrame(frame);
}

showEra();
requestAnimationFrame(frame);
