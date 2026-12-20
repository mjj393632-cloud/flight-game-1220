// Ember Archipelago — main loop, flight model, input, scoring, landing
// judgement, particles, and deterministic screenshot poses (?shot=...).
// Fly the gold rings down a volcanic island chain at sunset, then land on
// the lit runway. Keyboard and mouse, procedural audio, zero assets.

import { buildWorld, terrainHeight, runwayLocal, courseX, courseAlt, COURSE } from './world.js';
import { drawScene } from './render.js';
import { drawHud, drawTitle, drawPause, drawHelp, drawResults, headingDeg } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '1220', 10) || 1220;
const shot = params.get('shot');
const audio = new FlightAudio();

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function loadBest() {
  try { return Number(localStorage.getItem('ember-archipelago-best')) || 0; } catch { return 0; }
}
function saveBest(v) {
  try { localStorage.setItem('ember-archipelago-best', String(v)); } catch { /* private mode */ }
}

const game = {
  state: 'title', // title | flying | paused | help | results
  phase: 'rings', // rings | land
  view: 'chase',
  world: buildWorld(seed),
  plane: null,
  particles: [],
  score: 0,
  combo: 0,
  bestCombo: 0,
  comboTimer: 0,
  elapsed: 0,
  gust: 0,
  boosting: false,
  muted: false,
  best: loadBest(),
  toast: null,
  result: null,
  groundBelow: 0,
  helpFrom: 'title',
  frozen: Boolean(shot),
};

function spawnPlane() {
  return {
    x: courseX(0), y: courseAlt(0) + 10, z: -120,
    heading: Math.atan2(courseX(300) - courseX(0), 300),
    pitch: 0, roll: 0, speed: 104, throttle: 0.62, vs: 0,
  };
}
game.plane = spawnPlane();

function resetRun() {
  game.world = buildWorld(seed);
  game.plane = spawnPlane();
  game.particles = [];
  game.score = 0;
  game.combo = 0;
  game.bestCombo = 0;
  game.comboTimer = 0;
  game.elapsed = 0;
  game.phase = 'rings';
  game.result = null;
  game.toast = null;
}

function toast(text, color = '#ffe9c9', seconds = 2.2) {
  game.toast = { text, color, until: perfNow() + seconds };
}
function announce(text) { statusEl.textContent = text; }
function perfNow() { return performance.now() / 1000; }

function startFlight() {
  resetRun();
  game.state = 'flying';
  audio.ensureStarted();
  audio.click();
  toast('RING 1 — FOLLOW THE GOLD', '#ffbe46', 2.6);
  announce('Flight started. Fly through ring 1.');
}

// ---- Input ----------------------------------------------------------------

const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false, lastMove: -10 };

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  audio.ensureStarted();
  if (k === 'enter' || k === ' ') {
    if (game.state === 'title' || game.state === 'results') { startFlight(); return; }
  }
  if (k === 'r' && game.state !== 'title') { startFlight(); return; }
  if (k === 'c') {
    game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    toast(game.view === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW', '#7df0ff', 1.2);
  }
  if (k === 'm') {
    game.muted = audio.toggleMute();
    toast(game.muted ? 'SOUND OFF' : 'SOUND ON', '#7df0ff', 1.2);
  }
  if (k === 'p' || (k === 'escape' && game.state === 'flying')) {
    if (game.state === 'flying') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'flying';
  } else if (k === 'escape' && game.state === 'help') {
    game.state = game.helpFrom;
  }
  if (k === 'h') {
    if (game.state === 'help') game.state = game.helpFrom;
    else if (game.state !== 'results') { game.helpFrom = game.state; game.state = 'help'; }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  if (game.state === 'flying' && !shot) game.state = 'paused';
});
canvas.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / Math.max(1, W);
  mouse.y = e.clientY / Math.max(1, H);
  mouse.active = true;
  mouse.lastMove = perfNow();
});
canvas.addEventListener('pointerdown', () => {
  audio.ensureStarted();
  if (game.state === 'title' || game.state === 'results') startFlight();
});

// ---- Flight model ---------------------------------------------------------

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

function updateFlight(dt, time) {
  const p = game.plane;
  const prev = { x: p.x, y: p.y, z: p.z };

  // Controls: arrows/WASD primary, mouse adds a gentle steer.
  let pitchIn = 0, rollIn = 0;
  if (keys.has('arrowup') || keys.has('w')) pitchIn -= 1; // push: nose down
  if (keys.has('arrowdown') || keys.has('s')) pitchIn += 1; // pull: nose up
  if (keys.has('arrowleft') || keys.has('a')) rollIn -= 1;
  if (keys.has('arrowright') || keys.has('d')) rollIn += 1;
  if (mouse.active && time - mouse.lastMove < 4 && rollIn === 0 && pitchIn === 0) {
    rollIn = clamp((mouse.x - 0.5) * 2.4, -1, 1);
    pitchIn = clamp((0.5 - mouse.y) * 1.9, -1, 1);
    if (Math.abs(rollIn) < 0.08) rollIn = 0;
    if (Math.abs(pitchIn) < 0.08) pitchIn = 0;
  }
  if (keys.has('shift')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('control')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  game.boosting = keys.has(' ') && p.throttle > 0.15;

  // Stall: too slow and the wing lets go, nose drops until speed returns.
  const stalling = p.speed < 52;
  const pitchTarget = stalling ? -0.34 : pitchIn * 0.40;
  p.pitch = lerp(p.pitch, pitchTarget, 1 - Math.exp(-dt * 2.6));
  const rollTarget = rollIn * 0.98;
  p.roll = lerp(p.roll, rollTarget, 1 - Math.exp(-dt * 3.2));

  // Banked turn, coordinated by speed.
  p.heading += Math.sin(p.roll) * 0.62 * dt * clamp(105 / Math.max(50, p.speed), 0.72, 1.25);

  // Airspeed seeks throttle, bleeds in climbs, builds in dives.
  const targetSpeed = 34 + p.throttle * 98 + (game.boosting ? 34 : 0) - Math.sin(p.pitch) * 58;
  p.speed = lerp(p.speed, clamp(targetSpeed, 26, 185), 1 - Math.exp(-dt * 0.55));

  // Wind gusts between the islands grow as the course goes on.
  const gustStrength = 2.5 + Math.min(9, Math.max(0, p.z) / 650);
  game.gust = Math.sin(time * 0.55 + p.z * 0.0016) * gustStrength
    + Math.sin(time * 1.7 + 2.1) * gustStrength * 0.35;

  const liftSink = stalling ? -13 : p.speed < 62 ? -(62 - p.speed) * 0.22 : 0;
  p.vs = Math.sin(p.pitch) * p.speed * 0.82 + liftSink;
  const groundSpeed = Math.cos(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * groundSpeed * dt + Math.cos(p.heading) * game.gust * dt;
  p.z += Math.cos(p.heading) * groundSpeed * dt - Math.sin(p.heading) * game.gust * dt;
  p.y += p.vs * dt;
  if (p.y > 620) { p.y = 620; p.vs = Math.min(p.vs, 0); }

  game.elapsed += dt;
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }
  game.groundBelow = terrainHeight(game.world, p.x, p.z);

  spawnFlightParticles(dt, time);
  checkRingCrossing(prev);
  checkTouchdown();
  audio.update(p.throttle, p.speed, true);
}

function spawnFlightParticles(dt, time) {
  const p = game.plane;
  // Prop wash / exhaust haze trailing the floats.
  if (Math.random() < dt * 42) {
    game.particles.push({
      x: p.x - Math.sin(p.heading) * 8 + (Math.random() - 0.5) * 7,
      y: p.y - 4 + (Math.random() - 0.5) * 3,
      z: p.z - Math.cos(p.heading) * 8 + (Math.random() - 0.5) * 7,
      vx: -Math.sin(p.heading) * 14, vy: -2, vz: -Math.cos(p.heading) * 14,
      life: 0.9, maxLife: 0.9, size: 2.6, color: game.boosting ? '#9fe8ff' : '#ffe2c4', alpha: 0.4,
    });
  }
  // Sea spray when skimming low over the water.
  if (p.y < 26 && game.groundBelow < 3 && Math.random() < dt * 60) {
    game.particles.push({
      x: p.x + (Math.random() - 0.5) * 16, y: 1.5, z: p.z + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 12, vy: 7 + Math.random() * 9, vz: (Math.random() - 0.5) * 12,
      life: 0.8, maxLife: 0.8, size: 2.2, color: '#c8f4ee', alpha: 0.75, grav: -16,
    });
  }
  void time;
}

function burst(x, y, z, color, count, speed = 26) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = (Math.random() - 0.5) * Math.PI;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * speed * (0.4 + Math.random()),
      vy: Math.sin(e) * speed * 0.7 + 4,
      vz: Math.sin(a) * Math.cos(e) * speed * (0.4 + Math.random()),
      life: 1.1 + Math.random() * 0.5, maxLife: 1.4,
      size: 2.4, color, alpha: 0.95, grav: -7,
    });
  }
}

function checkRingCrossing(prev) {
  if (game.phase !== 'rings') return;
  const ring = game.world.rings.find((r) => r.state === 'next');
  if (!ring) return;
  const p = game.plane;
  if (prev.z < ring.z && p.z >= ring.z) {
    const t = (ring.z - prev.z) / Math.max(0.0001, p.z - prev.z);
    const cx = lerp(prev.x, p.x, t);
    const cy = lerp(prev.y, p.y, t);
    const dist = Math.hypot(cx - ring.x, cy - ring.y);
    if (dist <= ring.radius) {
      ring.state = 'passed';
      game.combo += 1;
      game.bestCombo = Math.max(game.bestCombo, game.combo);
      game.comboTimer = 14;
      const centreBonus = dist < 15 ? 150 : dist < 28 ? 60 : 0;
      const points = (300 + centreBonus) * Math.max(1, game.combo);
      game.score += points;
      burst(ring.x, ring.y, ring.z, '#ffbe46', 46);
      burst(ring.x, ring.y, ring.z, '#7df0ff', 22, 18);
      audio.chime(game.combo);
      toast(centreBonus >= 150 ? `DEAD CENTRE +${points}` : `RING ${ring.index + 1} +${points}`,
        centreBonus >= 150 ? '#a8f0d8' : '#ffbe46');
      announce(`Ring ${ring.index + 1} cleared. Score ${game.score}.`);
    } else {
      ring.state = 'missed';
      game.combo = 0;
      game.comboTimer = 0;
      toast(`MISSED RING ${ring.index + 1}`, '#ff9a80');
      announce(`Missed ring ${ring.index + 1}.`);
    }
    const next = game.world.rings.find((r) => r.state === 'waiting');
    if (next) {
      next.state = 'next';
    } else {
      game.phase = 'land';
      toast('ALL RINGS DONE — LAND ON THE LIT RUNWAY', '#a8f0d8', 3.4);
      announce('All rings done. Land on the lit runway.');
    }
  }
}

function finishRun(result) {
  game.result = result;
  game.state = 'results';
  if (game.score > game.best) {
    game.best = game.score;
    saveBest(game.best);
  }
  audio.update(0, 0, false);
  announce(`${result.headline}. Score ${game.score}.`);
}

function checkTouchdown() {
  const p = game.plane;
  const runway = game.world.runway;
  const local = runwayLocal(game.world, p.x, p.z);
  if (local && p.y <= runway.alt + 1.6) {
    const headingDiff = Math.abs(Math.atan2(
      Math.sin(p.heading - runway.heading), Math.cos(p.heading - runway.heading),
    ));
    const aligned = headingDiff < 0.30 || headingDiff > Math.PI - 0.30;
    const gentle = p.vs > -17;
    const slowEnough = p.speed < 102;
    const level = Math.abs(p.roll) < 0.42;
    if (aligned && gentle && slowEnough && level) {
      const centre = 1 - Math.abs(local.across) / runway.halfWidth;
      const touchdown = clamp(1 - Math.abs(local.along + 120) / 320, 0, 1);
      const softness = clamp(1 - Math.abs(p.vs) / 17, 0, 1);
      const quality = centre * 0.35 + touchdown * 0.3 + softness * 0.35;
      const grade = quality > 0.82 ? 'S — GREASED IT' : quality > 0.66 ? 'A — SILK'
        : quality > 0.5 ? 'B — TIDY' : quality > 0.34 ? 'C — FIRM' : 'D — ARRIVED';
      const bonus = Math.round(400 + quality * 1100);
      game.score += bonus;
      burst(p.x, runway.alt + 2, p.z, '#ffe2c4', 34, 15);
      audio.thud(false);
      finishRun({
        landed: true,
        headline: 'TOUCHDOWN!',
        detail: `Landing bonus +${bonus} · sink ${Math.abs(Math.round(p.vs * 6))} ft/min · ${Math.round(p.speed * 1.12)} kt`,
        grade,
      });
    } else {
      const why = !aligned ? 'You touched down across the strip.'
        : !gentle ? 'Too much sink — the floats dug in.'
        : !slowEnough ? 'Too fast — you ran out of island.'
        : 'Wingtip first. The lagoon wins.';
      burst(p.x, runway.alt + 3, p.z, '#ff9a60', 60, 30);
      audio.thud(true);
      finishRun({ landed: false, headline: 'RUNWAY INCIDENT', detail: why, grade: null });
    }
    return;
  }
  const ground = terrainHeight(game.world, p.x, p.z);
  if (p.y <= ground + 1.6) {
    if (ground < 3) {
      burst(p.x, 3, p.z, '#c8f4ee', 70, 30);
      audio.splash();
      finishRun({
        landed: false,
        headline: 'DITCHED IN THE LAGOON',
        detail: 'The floats held. The score did not.',
        grade: null,
      });
    } else {
      burst(p.x, ground + 4, p.z, '#ff9a60', 70, 34);
      audio.thud(true);
      finishRun({
        landed: false,
        headline: 'INTO THE BASALT',
        detail: 'The island was not a runway. Climb earlier next time.',
        grade: null,
      });
    }
  }
}

function updateParticles(dt) {
  for (const pt of game.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    if (pt.grav) pt.vy += pt.grav * dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}

// Title backdrop: the plane cruises the chain on its own behind the panel.
function updateTitleDemo(dt, time) {
  const p = game.plane;
  p.heading = Math.atan2(courseX(p.z + 420) - p.x, 420);
  p.roll = Math.sin(time * 0.4) * 0.22;
  p.pitch = Math.sin(time * 0.55) * 0.05;
  p.speed = 112;
  p.throttle = 0.68;
  p.vs = Math.sin(p.pitch) * p.speed * 0.82;
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.y = lerp(p.y, courseAlt(p.z) + 16, 1 - Math.exp(-dt * 0.8));
  if (p.z > 4200) game.plane = spawnPlane();
  game.groundBelow = terrainHeight(game.world, p.x, p.z);
  spawnFlightParticles(dt, time);
}

// ---- Screenshot poses -----------------------------------------------------
// ?shot=cover|rings|cockpit|land freezes a photogenic moment of real play.

function applyShotPose(name) {
  resetRun();
  game.state = 'flying';
  const p = game.plane;
  const rings = game.world.rings;
  if (name === 'cover' || name === 'rings') {
    const idx = name === 'cover' ? 2 : 5;
    for (let i = 0; i < idx; i++) rings[i].state = 'passed';
    rings[idx].state = 'next';
    const ring = rings[idx];
    const back = name === 'cover' ? 300 : 215;
    p.x = ring.x - 26; p.y = ring.y + 9; p.z = ring.z - back;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = name === 'cover' ? -0.34 : 0.46;
    p.pitch = 0.03;
    p.speed = 118; p.throttle = 0.78; p.vs = 4;
    game.score = idx * 900 + 450;
    game.combo = idx; game.bestCombo = idx; game.comboTimer = 11;
    game.elapsed = idx * 21 + 9;
    toast(name === 'cover' ? 'RING 3 — THREAD THE GOLD' : 'COMBO ×5 — KEEP IT CLEAN', '#ffbe46', 999);
  } else if (name === 'cockpit') {
    rings[0].state = 'passed';
    rings[1].state = 'next';
    const ring = rings[1];
    p.x = ring.x - 14; p.y = ring.y + 4; p.z = ring.z - 330;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.roll = 0.16; p.pitch = 0.02; p.speed = 112; p.throttle = 0.72; p.vs = 2;
    game.view = 'cockpit';
    game.score = 1250; game.combo = 1; game.bestCombo = 1; game.comboTimer = 12;
    game.elapsed = 31;
    toast('RING 2 AHEAD', '#ffbe46', 999);
  } else if (name === 'land') {
    for (const ring of rings) ring.state = 'passed';
    game.phase = 'land';
    const r = game.world.runway;
    const along = -450;
    p.x = r.x + along * Math.sin(r.heading) - 8;
    p.z = r.z + along * Math.cos(r.heading);
    p.y = r.alt + 44;
    p.heading = r.heading;
    p.roll = -0.07; p.pitch = -0.055; p.speed = 84; p.throttle = 0.34; p.vs = -7;
    game.score = 8450; game.combo = 0; game.bestCombo = 7; game.elapsed = 148;
    toast('FINAL APPROACH — RUNWAY IN SIGHT', '#a8f0d8', 999);
  }
  game.groundBelow = terrainHeight(game.world, p.x, p.z);
  // A little life in the still: exhaust haze and a fading ring burst.
  for (let i = 0; i < 26; i++) {
    game.particles.push({
      x: p.x - Math.sin(p.heading) * (10 + i * 4.4) + (Math.random() - 0.5) * 6,
      y: p.y - 4 - i * 0.24 + (Math.random() - 0.5) * 3,
      z: p.z - Math.cos(p.heading) * (10 + i * 4.4) + (Math.random() - 0.5) * 6,
      vx: 0, vy: 0, vz: 0,
      life: 1, maxLife: 1.2, size: 2.8, color: '#ffe2c4', alpha: 0.35,
    });
  }
}
if (shot) applyShotPose(shot);

// ---- Loop -----------------------------------------------------------------

let last = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const time = nowMs / 1000;

  if (!game.frozen) {
    if (game.state === 'flying') updateFlight(dt, time);
    else if (game.state === 'title') updateTitleDemo(dt, time);
    else if (game.state === 'results') audio.update(0, 0, false);
    updateParticles(dt);
  }

  const camera = drawScene(ctx, W, H, game, time);
  if (game.state === 'flying' || game.state === 'paused' || game.state === 'help') {
    drawHud(ctx, W, H, game, camera, time);
  }
  if (game.state === 'title') drawTitle(ctx, W, H, game, time);
  else if (game.state === 'paused') drawPause(ctx, W, H, game);
  else if (game.state === 'help') drawHelp(ctx, W, H);
  else if (game.state === 'results') {
    drawHud(ctx, W, H, game, camera, time);
    drawResults(ctx, W, H, game, time);
  }
}
requestAnimationFrame(frame);

// Small handle for automated play-testing; harmless in normal play.
window.__ember = {
  game,
  start: startFlight,
  headingDeg: () => headingDeg(game.plane),
  ringStates: () => game.world.rings.map((r) => r.state),
};
void COURSE;
