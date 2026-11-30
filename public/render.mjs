// Drawing only. Two canvases: `trails` keeps a fading glow behind each person,
// `stage` is cleared every frame and holds everything crisp.
//
// Colour is taste. A person's core shows what they want.
// Their glow shows what the algorithm offered them last.

const TRAIT_RGB = [[92, 255, 158], [84, 168, 255], [255, 86, 134]];
const GOLD = [255, 207, 90];
const UNKNOWN = [150, 158, 180];
const TAU = Math.PI * 2;
const MAX_BUBBLES = 16;

const css = (rgb, alpha = 1) => `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${alpha})`;

// A mix becomes 1 colour. The largest trait leads, and the result keeps full brightness.
export function mixColor(mix) {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < 3; i++) {
    const weight = (mix[i] / 100) ** 1.5;
    r += weight * TRAIT_RGB[i][0];
    g += weight * TRAIT_RGB[i][1];
    b += weight * TRAIT_RGB[i][2];
  }
  const scale = 255 / (Math.max(r, g, b) || 1);
  return [r * scale, g * scale, b * scale];
}
export const mood = rating => rating >= 80 ? '😍' : rating >= 60 ? '😊' : rating >= 40 ? '😐' : rating >= 20 ? '😕' : '😭';

export function createRenderer(trailsCanvas, stageCanvas) {
  const trails = trailsCanvas.getContext('2d');
  const stage = stageCanvas.getContext('2d');
  const sprites = new Map();
  let beams = [], bubbles = [], rings = [];
  let width = 0, height = 0, clock = 0;

  function resize(nextWidth, nextHeight) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = nextWidth;
    height = nextHeight;
    for (const canvas of [trailsCanvas, stageCanvas]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
    }
  }

  // One soft light per colour, drawn once and reused.
  function glow(rgb) {
    const key = (rgb[0] >> 5) << 6 | (rgb[1] >> 5) << 3 | rgb[2] >> 5;
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 64;
      const context = sprite.getContext('2d');
      const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
      light.addColorStop(0, css(rgb, 0.95));
      light.addColorStop(0.16, css(rgb, 0.5));
      light.addColorStop(0.45, css(rgb, 0.12));
      light.addColorStop(1, css(rgb, 0));
      context.fillStyle = light;
      context.fillRect(0, 0, 64, 64);
      sprites.set(key, sprite);
    }
    return sprite;
  }

  function light(context, rgb, x, y, radius, alpha) {
    context.globalAlpha = alpha;
    context.drawImage(glow(rgb), x - radius, y - radius, radius * 2, radius * 2);
  }

  function take(events, sim) {
    for (const event of events) {
      if (event.type === 'offer') {
        beams.push({ person: event.person, tower: event.tower, explore: event.explore, life: 1 });
      } else if (event.type === 'hire') {
        const here = bubbles.filter(bubble => bubble.tower === event.tower).length;
        if (bubbles.length < MAX_BUBBLES && here < MAX_BUBBLES / 3) {
          bubbles.push({ x: event.person.x, y: event.person.y, tower: event.tower, rating: event.rating, life: 1 });
        }
      } else if (event.type === 'era') {
        rings.push({ x: sim.plaza.x, y: sim.plaza.y, rgb: [238, 241, 248], reach: Math.hypot(width, height) * 0.6, life: 1, pace: 0.8 });
      } else if (event.type === 'vip') {
        rings.push({ x: sim.plaza.x, y: sim.plaza.y, rgb: GOLD, reach: Math.hypot(width, height) * 0.6, life: 1, pace: 0.6 });
      }
    }
  }

  function drawTrails(sim) {
    trails.globalCompositeOperation = 'destination-out';
    trails.globalAlpha = 1;
    trails.fillStyle = 'rgba(0,0,0,0.2)';
    trails.fillRect(0, 0, width, height);
    trails.globalCompositeOperation = 'lighter';
    const unit = sim.unit;
    for (const person of sim.people) {
      const offered = person.offer ? mixColor(person.offer) : UNKNOWN;
      const arrive = Math.min(1, person.age / 1.2);
      const inside = person.state === 'job';
      const strength = (person.offer ? 0.5 : 0.22) * (inside ? 0.45 : 1) * arrive;
      light(trails, offered, person.x, person.y, (inside ? 9 : 15) * unit, strength);
    }
    if (sim.vip) {
      const swell = 1 + Math.sin(clock * 2.2) * 0.08;
      light(trails, GOLD, sim.vip.x, sim.vip.y, 95 * unit * swell, 0.5);
      light(trails, GOLD, sim.vip.x, sim.vip.y, 34 * unit, 0.9);
    }
    trails.globalAlpha = 1;
  }

  function drawTower(tower, color, hot, unit) {
    const { x, y } = tower, radius = tower.radius * (1 + tower.pulse * 0.06);
    stage.globalCompositeOperation = 'lighter';
    light(stage, color, x, y, radius * (2.5 + tower.pulse * 0.5), 0.2 + tower.pulse * 0.12 + (hot ? 0.12 : 0));
    stage.globalCompositeOperation = 'source-over';
    stage.globalAlpha = 1;
    stage.fillStyle = 'rgba(6,7,12,0.78)';
    stage.beginPath();
    stage.arc(x, y, radius, 0, TAU);
    stage.fill();

    // The ring is the offer: 1 arc per trait, as long as its share.
    const gap = 0.07;
    let from = -Math.PI / 2;
    stage.lineWidth = (hot ? 6.5 : 5) * unit;
    stage.lineCap = 'butt';
    for (let i = 0; i < 3; i++) {
      const sweep = tower.mix[i] / 100 * TAU;
      if (sweep > gap * 1.5) {
        stage.strokeStyle = css(TRAIT_RGB[i]);
        stage.shadowColor = css(TRAIT_RGB[i]);
        stage.shadowBlur = 16 * unit;
        stage.beginPath();
        stage.arc(x, y, radius, from + gap / 2, from + sweep - gap / 2);
        stage.stroke();
      }
      from += sweep;
    }
    stage.shadowBlur = 0;
    stage.strokeStyle = css(color, hot ? 0.5 : 0.22);
    stage.lineWidth = 1;
    stage.setLineDash([2 * unit, 7 * unit]);
    stage.lineDashOffset = -clock * 9;
    stage.beginPath();
    stage.arc(x, y, radius + 11 * unit, 0, TAU);
    stage.stroke();
    stage.setLineDash([]);
  }

  // Outside each ring: how many people had their last job there, and how happy it made them.
  // The top ring has its text above it. On a narrow screen the header is there, so the text moves to the side.
  function drawStats(sim, stats) {
    const unit = sim.unit, size = Math.round(Math.max(11, 13 * unit));
    stage.globalCompositeOperation = 'source-over';
    stage.textBaseline = 'middle';
    sim.towers.forEach((tower, i) => {
      const { people, happy } = stats[i], clear = tower.radius + 46 * unit, gap = size * 0.75;
      const beside = i === 0 && width < 640;
      const x = beside ? tower.x + clear : tower.x;
      const y = beside ? tower.y : i === 0 ? tower.y - clear - gap : tower.y + clear + gap;
      stage.textAlign = beside ? 'left' : 'center';
      stage.font = `600 ${size}px ui-sans-serif, system-ui, sans-serif`;
      stage.fillStyle = '#eef1f8';
      stage.fillText(`${people} ${people === 1 ? 'person' : 'people'}`, x, y - gap);
      if (!people) return;
      stage.font = `500 ${size - 1}px ui-sans-serif, system-ui, sans-serif`;
      stage.fillStyle = 'rgba(238,241,248,0.62)';
      stage.fillText(`${mood(happy)} ${Math.round(happy)}% happy`, x, y + gap);
    });
  }

  function drawBeams(sim, towerColors, dt) {
    stage.globalCompositeOperation = 'lighter';
    stage.lineWidth = 1;
    for (const beam of beams) {
      beam.life -= dt * 2;
      if (beam.life <= 0 || beam.person.state === 'held') continue;
      const tower = sim.towers[beam.tower];
      stage.strokeStyle = css(beam.explore ? [255, 255, 255] : towerColors[beam.tower], beam.life * (beam.explore ? 0.75 : 0.42));
      stage.setLineDash(beam.explore ? [3, 5] : []);
      stage.beginPath();
      stage.moveTo(tower.x, tower.y);
      stage.lineTo(beam.person.x, beam.person.y);
      stage.stroke();
    }
    stage.setLineDash([]);
    beams = beams.filter(beam => beam.life > 0);
  }

  function drawPeople(sim, ui) {
    const unit = sim.unit;
    stage.globalCompositeOperation = 'source-over';
    for (const person of sim.people) {
      const inside = person.state === 'job';
      stage.globalAlpha = Math.min(1, person.age / 1.2) * (inside ? 0.8 : 1);
      stage.fillStyle = css(mixColor(person.taste));
      stage.beginPath();
      stage.arc(person.x, person.y, Math.max(1.6, (inside ? 1.9 : 2.7) * unit), 0, TAU);
      stage.fill();
      if (person.explore && person.state === 'seek') {
        stage.strokeStyle = 'rgba(255,255,255,0.7)';
        stage.lineWidth = 1;
        stage.beginPath();
        stage.arc(person.x, person.y, 6 * unit, 0, TAU);
        stage.stroke();
      }
    }
    stage.globalAlpha = 1;
    for (const [person, alpha, radius] of [[ui.hover, 0.5, 9], [ui.selected, 0.95, 10], [ui.held, 0.95, 14]]) {
      if (!person || person === sim.vip) continue;
      stage.strokeStyle = `rgba(255,255,255,${alpha})`;
      stage.lineWidth = 1.2;
      stage.beginPath();
      stage.arc(person.x, person.y, radius * unit, 0, TAU);
      stage.stroke();
    }
  }

  // The VIP: gold, far brighter than anyone, and every tower reaches for it.
  function drawVip(sim, ui) {
    const { vip, unit } = sim;
    const arrive = Math.min(1, vip.age / 1.5), swell = 1 + Math.sin(clock * 2.2) * 0.1;
    stage.globalCompositeOperation = 'lighter';
    for (const [i, tower] of sim.towers.entries()) {
      const dx = vip.x - tower.x, dy = vip.y - tower.y;
      stage.strokeStyle = css(GOLD, 0.13 * arrive);
      stage.lineWidth = 1;
      stage.beginPath();
      stage.moveTo(tower.x, tower.y);
      stage.lineTo(vip.x, vip.y);
      stage.stroke();
      const along = (clock * 0.55 + i / 3) % 1;
      light(stage, GOLD, tower.x + dx * along, tower.y + dy * along, 9 * unit, 0.9 * arrive * Math.sin(along * Math.PI));
    }
    light(stage, GOLD, vip.x, vip.y, 150 * unit * swell, 0.38 * arrive);
    light(stage, GOLD, vip.x, vip.y, 62 * unit * swell, 0.95 * arrive);
    light(stage, [255, 244, 214], vip.x, vip.y, 24 * unit, arrive);

    // Thin rays, slowly turning.
    stage.globalAlpha = 1;
    for (let ray = 0; ray < 4; ray++) {
      const angle = clock * 0.22 + ray * Math.PI / 4;
      const reach = (ray % 2 ? 58 : 118) * unit * swell * arrive;
      const dx = Math.cos(angle) * reach, dy = Math.sin(angle) * reach;
      const stroke = stage.createLinearGradient(vip.x - dx, vip.y - dy, vip.x + dx, vip.y + dy);
      stroke.addColorStop(0, css(GOLD, 0));
      stroke.addColorStop(0.5, css([255, 240, 200], 0.9));
      stroke.addColorStop(1, css(GOLD, 0));
      stage.strokeStyle = stroke;
      stage.lineWidth = ray % 2 ? 1 : 1.6;
      stage.beginPath();
      stage.moveTo(vip.x - dx, vip.y - dy);
      stage.lineTo(vip.x + dx, vip.y + dy);
      stage.stroke();
    }
    stage.globalCompositeOperation = 'source-over';
    stage.fillStyle = '#fffaf0';
    stage.beginPath();
    stage.arc(vip.x, vip.y, 4.6 * unit, 0, TAU);
    stage.fill();
    if (ui.hover === vip || ui.selected === vip) {
      stage.strokeStyle = css(GOLD, 0.9);
      stage.lineWidth = 1.2;
      stage.beginPath();
      stage.arc(vip.x, vip.y, 15 * unit, 0, TAU);
      stage.stroke();
    }
  }

  function drawBubbles(dt) {
    stage.globalCompositeOperation = 'source-over';
    stage.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    stage.textAlign = 'center';
    stage.textBaseline = 'middle';
    for (const bubble of bubbles) {
      bubble.life -= dt / 1.3;
      if (bubble.life <= 0) continue;
      const rise = (1 - bubble.life) * 26, y = bubble.y - 18 - rise;
      stage.globalAlpha = Math.min(1, bubble.life * 3, (1 - bubble.life) * 12);
      stage.fillStyle = 'rgba(15,17,26,0.94)';
      stage.strokeStyle = 'rgba(238,241,248,0.2)';
      stage.lineWidth = 1;
      stage.beginPath();
      stage.roundRect(bubble.x - 27, y - 11, 54, 22, 11);
      stage.moveTo(bubble.x - 4, y + 11);
      stage.lineTo(bubble.x, y + 16);
      stage.lineTo(bubble.x + 4, y + 11);
      stage.fill();
      stage.stroke();
      stage.fillStyle = '#eef1f8';
      stage.fillText(`${mood(bubble.rating)} ${bubble.rating}%`, bubble.x, y + 0.5);
    }
    stage.globalAlpha = 1;
    bubbles = bubbles.filter(bubble => bubble.life > 0);
  }

  function drawRings(dt) {
    stage.globalCompositeOperation = 'lighter';
    for (const ring of rings) {
      ring.life -= dt * ring.pace;
      if (ring.life <= 0) continue;
      const grown = 1 - ring.life ** 3;
      stage.strokeStyle = css(ring.rgb, ring.life ** 2 * 0.3);
      stage.lineWidth = 1;
      stage.beginPath();
      stage.arc(ring.x, ring.y, ring.reach * grown, 0, TAU);
      stage.stroke();
    }
    rings = rings.filter(ring => ring.life > 0);
  }

  function draw(sim, ui, dt, stats) {
    clock += dt;
    take(sim.events.splice(0), sim);
    const towerColors = sim.towers.map(tower => mixColor(tower.mix));
    drawTrails(sim);
    stage.globalAlpha = 1;
    stage.globalCompositeOperation = 'source-over';
    stage.clearRect(0, 0, width, height);
    drawRings(dt);
    drawBeams(sim, towerColors, dt);
    sim.towers.forEach((tower, i) => drawTower(tower, towerColors[i], ui.hotTower === i, sim.unit));
    drawStats(sim, stats);
    drawPeople(sim, ui);
    if (sim.vip) drawVip(sim, ui);
    drawBubbles(dt);
    stage.globalAlpha = 1;
  }

  return { resize, draw };
}
