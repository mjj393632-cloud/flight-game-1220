// HUD and screens for Ember Archipelago: compass tape, altitude and speed
// tapes, lit instrument cluster, score block, minimap, target marker,
// warnings, and the title / pause / results overlays.

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(18,10,24,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawHud(ctx, w, h, game, camera, time) {
  const plane = game.plane;
  const s = Math.min(w, h) / 720;
  ctx.save();
  ctx.textBaseline = 'middle';

  drawCompassTape(ctx, w, plane, s);
  drawTape(ctx, 26 * s, h * 0.30, h * 0.40, plane.y * 6, 100, 'ALT ft', '#7df0ff', s, 0);
  drawTape(ctx, w - 86 * s, h * 0.30, h * 0.40, plane.speed * 1.12, 20, 'SPD kt', '#ffd98a', s, 1);
  drawScoreBlock(ctx, game, s);
  drawInstrumentCluster(ctx, w, h, game, s);
  drawThrottleAndVs(ctx, w, h, game, s);
  drawMinimap(ctx, w, h, game, s, time);
  drawTargetMarker(ctx, w, h, game, camera, time, s);
  drawReticle(ctx, w, h, game, s);
  drawWarnings(ctx, w, h, game, time, s);
  drawToast(ctx, w, h, game, time, s);
  if (game.muted) {
    ctx.font = `600 ${15 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,233,201,0.8)';
    ctx.fillText('MUTED (M)', w - 20 * s, h - 18 * s);
  }
  ctx.restore();
}

function drawCompassTape(ctx, w, plane, s) {
  const hdg = headingDeg(plane);
  const tw = 380 * s, tx = w / 2 - tw / 2, ty = 16 * s, th = 40 * s;
  panel(ctx, tx, ty, tw, th, 10 * s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 10 * s); ctx.clip();
  const pxPerDeg = tw / 90;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * pxPerDeg;
    if (x < tx + 6 || x > tx + tw - 6) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#ffd98a' : 'rgba(255,233,201,0.55)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, ty + th - (major ? 16 : 10) * s);
    ctx.lineTo(x, ty + th - 3 * s);
    ctx.stroke();
    if (major) {
      ctx.font = `800 ${16 * s}px system-ui, sans-serif`;
      ctx.fillStyle = deg === 0 ? '#ffb84d' : '#ffe9c9';
      ctx.fillText(names[deg], x, ty + 13 * s);
    } else if (deg % 15 === 0) {
      ctx.font = `600 ${11 * s}px system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,233,201,0.7)';
      ctx.fillText(String(Math.round(deg / 10)).padStart(2, '0'), x, ty + 12 * s);
    }
  }
  ctx.restore();
  // Heading bug and readout.
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8 * s, ty + th + 2);
  ctx.lineTo(w / 2 + 8 * s, ty + th + 2);
  ctx.lineTo(w / 2, ty + th - 8 * s);
  ctx.closePath(); ctx.fill();
  panel(ctx, w / 2 - 52 * s, ty + th + 6 * s, 104 * s, 30 * s, 8 * s);
  ctx.font = `800 ${18 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, ty + th + 22 * s);
}

function drawTape(ctx, x, y, height, value, step, label, color, s, alignRight) {
  const tw = 60 * s;
  panel(ctx, x, y, tw, height, 10 * s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, tw, height, 10 * s); ctx.clip();
  const pxPerUnit = (height * 0.72) / (step * 4);
  const base = Math.round(value / step) * step;
  ctx.textAlign = alignRight ? 'right' : 'left';
  for (let d = -4; d <= 4; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const ty = y + height / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(255,233,201,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (alignRight) { ctx.moveTo(x + tw - 12 * s, ty); ctx.lineTo(x + tw - 4 * s, ty); }
    else { ctx.moveTo(x + 4 * s, ty); ctx.lineTo(x + 12 * s, ty); }
    ctx.stroke();
    ctx.font = `600 ${12.5 * s}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,233,201,0.85)';
    ctx.fillText(String(v), alignRight ? x + tw - 16 * s : x + 16 * s, ty);
  }
  ctx.restore();
  // Current value box.
  panel(ctx, x - 4 * s, y + height / 2 - 17 * s, tw + 8 * s, 34 * s, 8 * s);
  ctx.font = `800 ${19 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(String(Math.round(value)), x + tw / 2, y + height / 2 + 1);
  ctx.font = `700 ${12 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,201,0.85)';
  ctx.fillText(label, x + tw / 2, y - 13 * s);
}

function drawScoreBlock(ctx, game, s) {
  const x = 20 * s, y = 18 * s, w = 212 * s, h = 104 * s;
  panel(ctx, x, y, w, h, 12 * s);
  ctx.textAlign = 'left';
  ctx.font = `700 ${12 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,217,160,0.9)';
  ctx.fillText('SCORE', x + 16 * s, y + 20 * s);
  ctx.font = `800 ${30 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#fff3dc';
  ctx.fillText(game.score.toLocaleString('en-US'), x + 16 * s, y + 48 * s);
  ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#7df0ff';
  const ringsDone = game.world.rings.filter((r) => r.state === 'passed').length;
  ctx.fillText(`RINGS ${ringsDone}/${game.world.rings.length}`, x + 16 * s, y + 78 * s);
  ctx.fillStyle = '#ffe9c9';
  ctx.textAlign = 'right';
  ctx.fillText(fmtTime(game.elapsed), x + w - 16 * s, y + 78 * s);
  ctx.font = `600 ${11 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,201,0.7)';
  ctx.fillText('TIME', x + w - 16 * s, y + 20 * s);
  if (game.combo > 1) {
    ctx.textAlign = 'left';
    ctx.font = `800 ${17 * s}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffb84d';
    ctx.fillText(`COMBO ×${game.combo}`, x + 16 * s, y + h + 18 * s);
    // Combo decay bar.
    const frac = clamp(game.comboTimer / 14, 0, 1);
    ctx.fillStyle = 'rgba(255,184,77,0.25)';
    ctx.fillRect(x + 16 * s, y + h + 30 * s, 130 * s, 5 * s);
    ctx.fillStyle = '#ffb84d';
    ctx.fillRect(x + 16 * s, y + h + 30 * s, 130 * s * frac, 5 * s);
  }
}

function drawInstrumentCluster(ctx, w, h, game, s) {
  if (game.view === 'cockpit') return; // the panel itself carries them
  const plane = game.plane;
  const gauges = [
    { label: 'ALT', value: Math.round(plane.y * 6), frac: plane.y / 620, color: '#7df0ff' },
    { label: 'SPD', value: Math.round(plane.speed * 1.12), frac: plane.speed / 175, color: '#ffd98a' },
    { label: 'HDG', value: Math.round(headingDeg(plane)), frac: headingDeg(plane) / 360, color: '#ffb84d' },
  ];
  const baseX = 58 * s, baseY = h - 62 * s, r = 40 * s;
  panel(ctx, 14 * s, h - 122 * s, 262 * s, 108 * s, 14 * s);
  gauges.forEach((g, i) => {
    const gx = baseX + i * 84 * s, gy = baseY;
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#150e1c'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,140,0.75)';
    ctx.lineWidth = 1.8; ctx.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(255,225,190,0.7)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * r * 0.8, gy + Math.sin(a) * r * 0.8);
      ctx.lineTo(gx + Math.cos(a) * r * 0.93, gy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(g.frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = g.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = g.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * r * 0.78, gy + Math.sin(na) * r * 0.78);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe9c9';
    ctx.font = `800 ${15 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(g.value), gx, gy + r * 0.55);
    ctx.font = `700 ${10.5 * s}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,217,160,0.9)';
    ctx.fillText(g.label, gx, gy - r * 0.52);
  });
}

function drawThrottleAndVs(ctx, w, h, game, s) {
  const plane = game.plane;
  const x = w - 52 * s, y = h * 0.30 + h * 0.40 + 26 * s, bh = 118 * s;
  panel(ctx, x - 14 * s, y - 8 * s, 52 * s, bh + 44 * s, 10 * s);
  ctx.font = `700 ${11 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,201,0.9)';
  ctx.fillText('THR', x + 12 * s, y + 4 * s);
  ctx.fillStyle = 'rgba(255,233,201,0.18)';
  ctx.fillRect(x + 4 * s, y + 16 * s, 16 * s, bh - 30 * s);
  const fillH = (bh - 30 * s) * clamp(plane.throttle, 0, 1);
  const grad = ctx.createLinearGradient(0, y + bh - 14 * s, 0, y + 16 * s);
  grad.addColorStop(0, '#ff7a3c');
  grad.addColorStop(1, '#ffd98a');
  ctx.fillStyle = grad;
  ctx.fillRect(x + 4 * s, y + bh - 14 * s - fillH, 16 * s, fillH);
  ctx.font = `800 ${14 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, x + 12 * s, y + bh + 22 * s);
  // Vertical speed readout under the throttle.
  const vs = Math.round(plane.vs * 6);
  ctx.font = `700 ${12.5 * s}px system-ui, sans-serif`;
  ctx.fillStyle = vs < -90 ? '#ff8a70' : '#a8f0d8';
  ctx.fillText(`V/S ${vs > 0 ? '+' : ''}${vs}`, x + 12 * s, y + bh + 42 * s);
  if (game.boosting) {
    ctx.font = `800 ${13 * s}px system-ui, sans-serif`;
    ctx.fillStyle = '#7df0ff';
    ctx.fillText('BOOST', x + 12 * s, y - 22 * s);
  }
}

function drawMinimap(ctx, w, h, game, s, time) {
  const r = 74 * s;
  const cx = w - r - 94 * s, cy = h - r - 22 * s;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,38,48,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.clip();
  const range = 2600;
  const toMap = (x, z) => ({
    x: cx + ((x - game.plane.x) / range) * r,
    y: cy - ((z - game.plane.z) / range) * r,
  });
  for (const isl of game.world.islands) {
    const p = toMap(isl.x, isl.z);
    if (Math.hypot(p.x - cx, p.y - cy) > r + 20) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, (isl.radius / range) * r), 0, Math.PI * 2);
    ctx.fillStyle = isl.flat ? 'rgba(255,217,138,0.85)' : 'rgba(160,110,90,0.8)';
    ctx.fill();
  }
  for (const ring of game.world.rings) {
    const p = toMap(ring.x, ring.z);
    if (Math.hypot(p.x - cx, p.y - cy) > r) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, ring.state === 'next' ? 5 * s : 3.4 * s, 0, Math.PI * 2);
    ctx.fillStyle = ring.state === 'passed' ? '#6effaa'
      : ring.state === 'missed' ? '#ff5a50'
      : ring.state === 'next' ? (Math.sin(time * 5) > 0 ? '#ffbe46' : '#ffe9c9')
      : '#5ae1dc';
    ctx.fill();
  }
  const rw = toMap(game.world.runway.x, game.world.runway.z);
  if (Math.hypot(rw.x - cx, rw.y - cy) <= r) {
    ctx.save();
    ctx.translate(rw.x, rw.y);
    ctx.rotate(game.world.runway.heading);
    ctx.fillStyle = '#fff3dc';
    ctx.fillRect(-2.4 * s, -11 * s, 4.8 * s, 22 * s);
    ctx.restore();
  }
  // The plane, heading up the map.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(game.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(255,190,70,0.9)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, -10 * s); ctx.lineTo(6.5 * s, 7 * s); ctx.lineTo(0, 3.4 * s); ctx.lineTo(-6.5 * s, 7 * s);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.font = `800 ${13 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb84d';
  ctx.fillText('N', cx, cy - r + 13 * s);
}

function drawTargetMarker(ctx, w, h, game, camera, time, s) {
  const target = game.phase === 'land'
    ? { x: game.world.runway.x, y: game.world.runway.alt + 6, z: game.world.runway.z, label: 'RUNWAY' }
    : game.world.rings.find((r) => r.state === 'next');
  if (!target) return;
  const label = game.phase === 'land' ? 'RUNWAY' : `RING ${target.index + 1}`;
  const dist = Math.hypot(target.x - game.plane.x, target.y - game.plane.y, target.z - game.plane.z);
  const p = camera.project(target);
  const margin = 74 * s;
  let x, y, onScreen = false;
  if (p && p.x > margin && p.x < w - margin && p.y > margin && p.y < h - margin) {
    x = p.x; y = p.y; onScreen = true;
  } else {
    // Clamp to the edge with a direction chevron.
    let dx, dy;
    if (p) { dx = p.x - w / 2; dy = p.y - h / 2; }
    else {
      const rel = Math.atan2(target.x - game.plane.x, target.z - game.plane.z) - game.plane.heading;
      dx = Math.sin(rel); dy = -Math.cos(rel);
    }
    const scale = Math.min((w / 2 - margin) / Math.max(1, Math.abs(dx)), (h / 2 - margin) / Math.max(1, Math.abs(dy)));
    x = w / 2 + dx * scale;
    y = h / 2 + dy * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = '#ffbe46';
    ctx.beginPath();
    ctx.moveTo(16 * s, 0); ctx.lineTo(-6 * s, -9 * s); ctx.lineTo(-6 * s, 9 * s);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (onScreen) {
    const pulse = 1 + 0.12 * Math.sin(time * 4.5);
    ctx.strokeStyle = 'rgba(255,190,70,0.95)';
    ctx.lineWidth = 2.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    const d = 17 * s * pulse;
    ctx.strokeRect(-d, -d, d * 2, d * 2);
    ctx.restore();
  }
  ctx.font = `800 ${14 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c9';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 6;
  ctx.fillText(`${label} · ${Math.round(dist)} m`, x, y + 36 * s);
  ctx.shadowBlur = 0;
}

function drawReticle(ctx, w, h, game, s) {
  const cx = w / 2, cy = h * (game.view === 'cockpit' ? 0.46 : 0.44);
  ctx.strokeStyle = 'rgba(255,240,215,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, 13 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 26 * s, cy); ctx.lineTo(cx - 17 * s, cy);
  ctx.moveTo(cx + 17 * s, cy); ctx.lineTo(cx + 26 * s, cy);
  ctx.moveTo(cx, cy - 26 * s); ctx.lineTo(cx, cy - 17 * s);
  ctx.stroke();
  // Flight-path marker: where the nose is actually taking you.
  const fpmY = cy + clamp(-game.plane.vs * 1.1, -46, 46) * s;
  ctx.strokeStyle = '#7df0ff';
  ctx.beginPath(); ctx.arc(cx, fpmY, 6 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 14 * s, fpmY); ctx.lineTo(cx - 6 * s, fpmY);
  ctx.moveTo(cx + 6 * s, fpmY); ctx.lineTo(cx + 14 * s, fpmY);
  ctx.stroke();
}

function drawWarnings(ctx, w, h, game, time, s) {
  const warnings = [];
  if (game.state === 'flying' && game.plane.speed < 52 && game.plane.y > game.groundBelow + 14) {
    warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff6a50']);
  }
  if (game.state === 'flying' && game.plane.y - game.groundBelow < 26 && game.plane.vs < -16 && game.phase !== 'land') {
    warnings.push(['PULL UP', '#ff6a50']);
  }
  if (game.state === 'flying' && Math.abs(game.gust) > 7) {
    warnings.push([game.gust > 0 ? 'WIND GUST →' : '← WIND GUST', '#ffd98a']);
  }
  warnings.forEach(([text, color], i) => {
    if (Math.sin(time * 7) < -0.55 && i === 0) return; // blink the urgent one
    ctx.font = `800 ${19 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 8;
    ctx.fillText(text, w / 2, h * 0.70 + i * 28 * s);
    ctx.shadowBlur = 0;
  });
}

function drawToast(ctx, w, h, game, time, s) {
  if (!game.toast || time > game.toast.until) return;
  const remain = game.toast.until - time;
  ctx.globalAlpha = clamp(remain / 0.4, 0, 1);
  ctx.font = `800 ${26 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = game.toast.color || '#ffe9c9';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 10;
  ctx.fillText(game.toast.text, w / 2, h * 0.24);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

// ---- Overlays -------------------------------------------------------------

export function drawTitle(ctx, w, h, game, time) {
  const s = Math.min(w, h) / 720;
  const pw = Math.min(620 * s, w * 0.92);
  const ph = 470 * s;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  ctx.fillStyle = 'rgba(14,7,20,0.58)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, x, y, pw, ph, 20 * s);
  ctx.textAlign = 'center';
  ctx.font = `800 ${15 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#7df0ff';
  ctx.fillText('GOLDEN HOUR · VOLCANIC ISLAND CHAIN · ONE SEAPLANE', w / 2, y + 44 * s);
  const title = ctx.createLinearGradient(0, y + 58 * s, 0, y + 150 * s);
  title.addColorStop(0, '#fff3c4');
  title.addColorStop(1, '#ff8a4d');
  ctx.font = `900 ${64 * s}px system-ui, sans-serif`;
  ctx.fillStyle = title;
  ctx.shadowColor = 'rgba(255,130,60,0.55)';
  ctx.shadowBlur = 24;
  ctx.fillText('EMBER', w / 2, y + 100 * s);
  ctx.fillText('ARCHIPELAGO', w / 2, y + 162 * s);
  ctx.shadowBlur = 0;
  ctx.font = `600 ${17.5 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText('Thread 10 glowing rings between the lava islands,', w / 2, y + 202 * s);
  ctx.fillText('then grease the landing on the lit island runway.', w / 2, y + 228 * s);

  const rows = [
    ['↑ ↓ / W S', 'pitch'], ['← → / A D', 'bank & turn'],
    ['Shift / Ctrl', 'throttle'], ['Space', 'boost'],
    ['Mouse', 'gentle steer'], ['C', 'cockpit / chase'],
    ['P', 'pause'], ['R', 'restart'], ['M', 'mute'], ['H', 'help'],
  ];
  ctx.font = `600 ${15 * s}px system-ui, sans-serif`;
  rows.forEach(([key, action], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const rx = x + pw * (col === 0 ? 0.08 : 0.54);
    const ry = y + (262 + row * 30) * s;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(key, rx, ry);
    ctx.fillStyle = 'rgba(255,233,201,0.88)';
    ctx.fillText(action, rx + 118 * s, ry);
  });
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.4);
  ctx.textAlign = 'center';
  ctx.font = `800 ${21 * s}px system-ui, sans-serif`;
  ctx.fillStyle = `rgba(255,220,160,${pulse})`;
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, y + ph - 30 * s);
  if (game.best > 0) {
    ctx.font = `600 ${14 * s}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(125,240,255,0.9)';
    ctx.fillText(`Best score ${game.best.toLocaleString('en-US')}`, w / 2, y + ph + 24 * s);
  }
}

export function drawPause(ctx, w, h, game) {
  const s = Math.min(w, h) / 720;
  ctx.fillStyle = 'rgba(14,7,20,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = `900 ${52 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#fff3dc';
  ctx.fillText('PAUSED', w / 2, h / 2 - 30 * s);
  ctx.font = `600 ${18 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText('P or Esc to resume · R to restart · C for cockpit view', w / 2, h / 2 + 22 * s);
  drawControlsList(ctx, w, h / 2 + 70 * s, s);
}

export function drawHelp(ctx, w, h) {
  const s = Math.min(w, h) / 720;
  ctx.fillStyle = 'rgba(14,7,20,0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = `900 ${40 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#fff3dc';
  ctx.fillText('HOW TO FLY', w / 2, h * 0.20);
  ctx.font = `600 ${17 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9c9';
  const lines = [
    'Fly through the gold ring, then the next. Centre hits and fast',
    'chains build your combo. After ring 10, land on the lit runway:',
    'slow, wings level, gentle sink, lined up with the strip.',
    'Watch the stall: too slow and the nose drops. Mind the gusts',
    'between islands, and keep off the basalt.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.20 + (44 + i * 27) * s));
  drawControlsList(ctx, w, h * 0.20 + 210 * s, s);
  ctx.font = `700 ${16 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('H or Esc to close', w / 2, h * 0.20 + 330 * s);
}

function drawControlsList(ctx, w, y, s) {
  const rows = [
    '↑ ↓ / W S — pitch      ← → / A D — bank & turn      Mouse — gentle steer',
    'Shift / Ctrl — throttle      Space — boost      C — cockpit / chase',
    'P — pause      R — restart      M — mute      H — help',
  ];
  ctx.textAlign = 'center';
  ctx.font = `600 ${16 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,233,201,0.92)';
  rows.forEach((row, i) => ctx.fillText(row, w / 2, y + i * 30 * s));
}

export function drawResults(ctx, w, h, game, time) {
  const s = Math.min(w, h) / 720;
  const r = game.result;
  ctx.fillStyle = 'rgba(14,7,20,0.52)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(560 * s, w * 0.92), ph = 440 * s;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 20 * s);
  ctx.textAlign = 'center';
  ctx.font = `900 ${46 * s}px system-ui, sans-serif`;
  ctx.fillStyle = r.landed ? '#a8f0d8' : '#ff9a80';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 14;
  ctx.fillText(r.headline, w / 2, y + 66 * s);
  ctx.shadowBlur = 0;
  ctx.font = `600 ${17.5 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffe9c9';
  ctx.fillText(r.detail, w / 2, y + 104 * s);
  if (r.grade) {
    ctx.font = `900 ${74 * s}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffbe46';
    ctx.shadowColor = 'rgba(255,170,60,0.7)';
    ctx.shadowBlur = 26;
    ctx.fillText(r.grade, w / 2, y + 182 * s);
    ctx.shadowBlur = 0;
  }
  const ringsDone = game.world.rings.filter((ring) => ring.state === 'passed').length;
  const stats = [
    ['Rings', `${ringsDone} / ${game.world.rings.length}`],
    ['Best combo', `×${game.bestCombo}`],
    ['Time', fmtTime(game.elapsed)],
    ['Score', game.score.toLocaleString('en-US')],
    ['Best', Math.max(game.best, game.score).toLocaleString('en-US')],
  ];
  stats.forEach(([label, value], i) => {
    const ry = y + (232 + i * 34) * s;
    ctx.font = `600 ${16.5 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,217,160,0.9)';
    ctx.fillText(label, x + 70 * s, ry);
    ctx.textAlign = 'right';
    ctx.font = `800 ${18 * s}px system-ui, sans-serif`;
    ctx.fillStyle = '#fff3dc';
    ctx.fillText(value, x + pw - 70 * s, ry);
  });
  const pulse = 0.75 + 0.25 * Math.sin(time * 3.4);
  ctx.textAlign = 'center';
  ctx.font = `800 ${19 * s}px system-ui, sans-serif`;
  ctx.fillStyle = `rgba(255,220,160,${pulse})`;
  ctx.fillText('ENTER OR CLICK TO FLY AGAIN', w / 2, y + ph - 26 * s);
}
