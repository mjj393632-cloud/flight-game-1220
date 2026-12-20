// Scene rendering for Ember Archipelago: a small hand-rolled 3D projector
// over canvas 2D. Sunset sky, glittering teal sea, basalt islands with
// glowing lava seams, palm silhouettes, target rings, a lit runway, and the
// seaplane itself in chase or cockpit view. All procedural, no assets.

import { terrainHeight } from './world.js';

const SUN_DIR = normalize({ x: -0.38, y: 0.17, z: 1 });

function normalize(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// Camera basis from the plane: chase cam sits behind and above, cockpit cam
// sits at the pilot's eyes. project() maps world points to screen points.
export function makeCamera(plane, view, w, h, time) {
  const heading = plane.heading;
  const camPitch = plane.pitch * 0.55 + (view === 'cockpit' ? 0.02 : -0.045);
  const fwd = {
    x: Math.sin(heading) * Math.cos(camPitch),
    y: Math.sin(camPitch),
    z: Math.cos(heading) * Math.cos(camPitch),
  };
  const right = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
  const up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const back = view === 'cockpit' ? -2 : 58;
  const lift = view === 'cockpit' ? 3.2 : 17;
  const bob = view === 'cockpit' ? Math.sin(time * 23) * 0.12 : Math.sin(time * 1.7) * 0.7;
  const cam = {
    x: plane.x - Math.sin(heading) * back,
    y: plane.y + lift + bob,
    z: plane.z - Math.cos(heading) * back,
  };
  const focal = h * 1.05;
  const cx = w / 2, cy = h * (view === 'cockpit' ? 0.46 : 0.44);
  function project(p) {
    const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
    const z = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (z < 2) return null;
    const x = dx * right.x + dy * right.y + dz * right.z;
    const y = dx * up.x + dy * up.y + dz * up.z;
    return { x: cx + (x / z) * focal, y: cy - (y / z) * focal, z, scale: focal / z };
  }
  return { cam, fwd, right, up, project, focal, cx, cy, heading };
}

export function drawScene(ctx, w, h, game, time) {
  const { plane, world, view } = game;
  const camera = makeCamera(plane, view, w, h, time);
  drawSky(ctx, w, h, camera, time);
  drawSea(ctx, w, h, camera, plane, time);
  drawClouds(ctx, camera, world, plane, false);
  drawIslands(ctx, camera, world, plane, time);
  drawRunway(ctx, camera, world, time);
  drawRings(ctx, camera, world, game, time);
  drawClouds(ctx, camera, world, plane, true);
  drawBirds(ctx, camera, plane, time);
  drawParticles(ctx, camera, game.particles);
  if (view === 'cockpit') drawCockpit(ctx, w, h, game, time);
  else drawSeaplane(ctx, w, h, game, time);
  // Warm vignette to seat the sunset.
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(24,6,20,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  return camera;
}

function drawSky(ctx, w, h, camera, time) {
  const horizon = camera.project({
    x: camera.cam.x + camera.fwd.x * 3000,
    y: camera.cam.y,
    z: camera.cam.z + camera.fwd.z * 3000,
  });
  const horizonY = horizon ? horizon.y : h * 0.5;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, '#241536');
  sky.addColorStop(0.34, '#5b2a52');
  sky.addColorStop(0.62, '#b84a4e');
  sky.addColorStop(0.85, '#f07f45');
  sky.addColorStop(1, '#ffc46b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Early stars up top.
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 137.5) % 1) * w + ((i * 61) % 97);
    const sy = ((i * 89.3) % 1) * h * 0.3;
    const tw = 0.25 + 0.55 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * Math.max(0, 1 - sy / (h * 0.32));
    ctx.fillStyle = '#ffe9d0';
    ctx.fillRect(sx % w, sy, 1.6, 1.6);
  }
  ctx.restore();

  // The sun, low over the chain, with a halo.
  const sunPos = camera.project({
    x: camera.cam.x + SUN_DIR.x * 4000,
    y: camera.cam.y + SUN_DIR.y * 4000,
    z: camera.cam.z + SUN_DIR.z * 4000,
  });
  if (sunPos) {
    const r = h * 0.085;
    const halo = ctx.createRadialGradient(sunPos.x, sunPos.y, r * 0.2, sunPos.x, sunPos.y, r * 5.2);
    halo.addColorStop(0, 'rgba(255,214,140,0.85)');
    halo.addColorStop(0.25, 'rgba(255,160,80,0.35)');
    halo.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sunPos.x, sunPos.y, r * 5.2, 0, Math.PI * 2); ctx.fill();
    const disc = ctx.createLinearGradient(0, sunPos.y - r, 0, sunPos.y + r);
    disc.addColorStop(0, '#fff3c4');
    disc.addColorStop(1, '#ff9a4d');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(sunPos.x, sunPos.y, r, 0, Math.PI * 2); ctx.fill();
  }
  camera.horizonY = horizonY;
  camera.sunScreen = sunPos;
}

function drawSea(ctx, w, h, camera, plane, time) {
  const horizonY = clamp(camera.horizonY ?? h * 0.5, -h * 0.4, h);
  const sea = ctx.createLinearGradient(0, horizonY, 0, h);
  sea.addColorStop(0, '#e8905a');
  sea.addColorStop(0.12, '#7e5a63');
  sea.addColorStop(0.3, '#1d5f6b');
  sea.addColorStop(1, '#0a3542');
  ctx.fillStyle = sea;
  ctx.fillRect(0, Math.max(0, horizonY), w, h);

  // Sun glitter path under the sun.
  if (camera.sunScreen) {
    const sx = camera.sunScreen.x;
    for (let i = 0; i < 70; i++) {
      const t = i / 70;
      const y = horizonY + Math.pow(t, 1.6) * (h - horizonY);
      const spread = 14 + t * w * 0.16;
      const off = Math.sin(i * 12.9898 + Math.floor(time * 3) * 0.7) * spread;
      const len = 6 + t * 46 * (0.5 + 0.5 * Math.sin(i * 78.233));
      ctx.globalAlpha = 0.10 + t * 0.3;
      ctx.fillStyle = '#ffd9a0';
      ctx.fillRect(sx + off - len / 2, y, len, 1 + t * 2.4);
    }
    ctx.globalAlpha = 1;
  }

  // Projected swell grid, snapped to world coordinates so it streams past.
  ctx.lineWidth = 1;
  const step = 90;
  const range = 1500;
  const gx = Math.floor((plane.x - range) / step) * step;
  const gz = Math.floor((plane.z - range) / step) * step;
  ctx.strokeStyle = 'rgba(140,230,220,0.13)';
  ctx.beginPath();
  for (let x = gx; x < plane.x + range; x += step) {
    let pen = false;
    for (let z = gz; z < plane.z + range; z += step / 2) {
      const p = camera.project({ x, y: Math.sin(x * 0.02 + z * 0.013 + time * 1.3) * 1.1, z });
      if (!p || p.x < -80 || p.x > w + 80 || p.y < horizonY - 4 || p.y > h + 40) { pen = false; continue; }
      if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
    }
  }
  for (let z = gz; z < plane.z + range; z += step) {
    let pen = false;
    for (let x = gx; x < plane.x + range; x += step / 2) {
      const p = camera.project({ x, y: Math.sin(x * 0.017 + z * 0.02 + time * 1.1) * 1.1, z });
      if (!p || p.x < -80 || p.x > w + 80 || p.y < horizonY - 4 || p.y > h + 40) { pen = false; continue; }
      if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
    }
  }
  ctx.stroke();
}

function drawClouds(ctx, camera, world, plane, near) {
  const sorted = world.clouds
    .map((c) => ({ c, d: Math.hypot(c.x - plane.x, c.z - plane.z) }))
    .filter(({ d }) => (near ? d < 700 : d >= 700) && d < 4200)
    .sort((a, b) => b.d - a.d);
  for (const { c } of sorted) {
    const p = camera.project(c);
    if (!p) continue;
    const s = c.scale * p.scale;
    if (s < 4 || p.x < -s * 2 || p.x > 2600) continue;
    const warm = c.shade;
    ctx.save();
    ctx.globalAlpha = near ? 0.5 : 0.78;
    for (let i = 0; i < 6; i++) {
      const ox = Math.sin(i * 2.4 + c.shade * 9) * s * 0.55;
      const oy = Math.cos(i * 1.9 + c.shade * 5) * s * 0.12;
      const r = s * (0.34 + 0.16 * Math.sin(i * 3.1 + c.shade * 7) ** 2);
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.3, r * 0.1, p.x + ox, p.y + oy, r);
      g.addColorStop(0, warm > 0.5 ? 'rgba(255,205,170,0.85)' : 'rgba(255,180,160,0.8)');
      g.addColorStop(0.7, 'rgba(190,105,120,0.45)');
      g.addColorStop(1, 'rgba(140,80,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * 1.5, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function islandColors(isl, facetAngle, band = 1) {
  // Facets facing the sun catch amber; the rest fall into plum shadow.
  // The lower band is scrubby green-brown vegetation.
  const facing = 0.5 + 0.5 * Math.cos(facetAngle - Math.atan2(SUN_DIR.x, SUN_DIR.z));
  const warm = Math.pow(facing, 1.6);
  if (isl.flat) {
    const r = Math.round(lerp(52, 128, warm));
    const g = Math.round(lerp(66, 118, warm));
    const b = Math.round(lerp(48, 70, warm));
    return `rgb(${r},${g},${b})`;
  }
  if (band === 0) {
    const r = Math.round(lerp(38, 118, warm) + isl.tone * 10);
    const g = Math.round(lerp(52, 104, warm) + isl.tone * 8);
    const b = Math.round(lerp(44, 62, warm));
    return `rgb(${r},${g},${b})`;
  }
  const r = Math.round(lerp(43, 166, warm) + isl.tone * 14);
  const g = Math.round(lerp(34, 96, warm) + isl.tone * 8);
  const b = Math.round(lerp(58, 74, warm));
  return `rgb(${r},${g},${b})`;
}

function drawIslands(ctx, camera, world, plane, time) {
  const sorted = world.islands
    .map((isl) => ({ isl, d: Math.hypot(isl.x - plane.x, isl.z - plane.z) }))
    .filter(({ d, isl }) => d < 4600 + isl.radius)
    .sort((a, b) => b.d - a.d);
  for (const { isl, d } of sorted) {
    const peak = camera.project({ x: isl.peakX, y: isl.height, z: isl.peakZ });
    const rimPts = isl.rim.map((p) => camera.project(p));
    if (!peak || rimPts.some((p) => !p)) {
      // Partly behind the camera: skip rather than smear.
      if (d > isl.radius + 120) continue;
      if (!peak) continue;
    }
    // Shallow lagoon ring.
    ctx.beginPath();
    isl.rim.forEach((p, i) => {
      const q = camera.project({
        x: isl.x + (p.x - isl.x) * 1.22, y: 0.4, z: isl.z + (p.z - isl.z) * 1.22,
      });
      if (!q) return;
      if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(64,200,190,0.20)';
    ctx.fill();
    // Sandy rim.
    ctx.beginPath();
    rimPts.forEach((p, i) => { if (p) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } });
    ctx.closePath();
    ctx.fillStyle = '#c98d5f';
    ctx.fill();
    // Basalt facets in two tiers: vegetated lower slopes, bare upper cone.
    const n = isl.rim.length;
    const midPts = isl.rim.map((p) => camera.project({
      x: lerp(p.x, isl.peakX, 0.52),
      y: isl.height * 0.40,
      z: lerp(p.z, isl.peakZ, 0.52),
    }));
    for (let i = 0; i < n; i++) {
      const a = rimPts[i], b = rimPts[(i + 1) % n];
      const ma = midPts[i], mb = midPts[(i + 1) % n];
      if (!a || !b || !ma || !mb) continue;
      const midAngle = Math.atan2(
        (isl.rim[i].x + isl.rim[(i + 1) % n].x) / 2 - isl.x,
        (isl.rim[i].z + isl.rim[(i + 1) % n].z) / 2 - isl.z,
      );
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(mb.x, mb.y);
      ctx.lineTo(ma.x, ma.y);
      ctx.closePath();
      ctx.fillStyle = islandColors(isl, midAngle, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(peak.x, peak.y);
      ctx.lineTo(ma.x, ma.y);
      ctx.lineTo(mb.x, mb.y);
      ctx.closePath();
      ctx.fillStyle = islandColors(isl, midAngle, 1);
      ctx.fill();
      // Ash cap near the summit.
      if (isl.height > 55) {
        ctx.beginPath();
        ctx.moveTo(peak.x, peak.y);
        ctx.lineTo(lerp(peak.x, a.x, 0.34), lerp(peak.y, a.y, 0.34));
        ctx.lineTo(lerp(peak.x, b.x, 0.34), lerp(peak.y, b.y, 0.34));
        ctx.closePath();
        ctx.fillStyle = 'rgba(232,214,196,0.5)';
        ctx.fill();
      }
    }
    // Glowing lava seams running down from the crater.
    if (d < 3400) {
      for (const seam of isl.seams) {
        ctx.beginPath();
        const steps = 7;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const ang = seam.angle + Math.sin(t * 5 + seam.wobble) * 0.14;
          const rad = isl.radius * 0.92 * t;
          const x = isl.peakX + Math.sin(ang) * rad;
          const z = isl.peakZ + Math.cos(ang) * rad;
          const y = isl.height * Math.pow(1 - t * 0.92, 1.35) + 0.8;
          const p = camera.project({ x, y, z });
          if (!p) break;
          if (s === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        const pulse = 0.72 + 0.28 * Math.sin(time * 2.2 + seam.wobble);
        ctx.strokeStyle = `rgba(255,${Math.round(110 + 60 * pulse)},40,${0.85 * pulse})`;
        ctx.lineWidth = Math.max(1, seam.width * (peak.scale || 1) * 2.2);
        ctx.shadowColor = 'rgba(255,90,30,0.9)';
        ctx.shadowBlur = 9;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      // Crater glow.
      const glow = ctx.createRadialGradient(peak.x, peak.y, 0, peak.x, peak.y, Math.max(6, 26 * peak.scale));
      glow.addColorStop(0, 'rgba(255,150,60,0.55)');
      glow.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(peak.x, peak.y, Math.max(6, 26 * peak.scale), 0, Math.PI * 2); ctx.fill();
    }
    if (d < 1100) drawPalms(ctx, camera, world, isl, time);
  }
}

function drawPalms(ctx, camera, world, isl, time) {
  ctx.strokeStyle = 'rgba(26,18,30,0.92)';
  ctx.lineCap = 'round';
  for (const palm of isl.palms) {
    const baseY = terrainHeight(world, palm.x, palm.z);
    const base = camera.project({ x: palm.x, y: baseY, z: palm.z });
    const top = camera.project({ x: palm.x + palm.lean * 6, y: baseY + palm.h, z: palm.z });
    if (!base || !top) continue;
    const s = top.scale;
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + palm.lean * 4 * s, (base.y + top.y) / 2, top.x, top.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 1.1 * s);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.sin(time * 1.4 + palm.x) * 0.05;
      const len = 9 * s;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(
        top.x + Math.cos(a) * len * 0.7, top.y - Math.abs(Math.sin(a)) * len * 0.35 - len * 0.18,
        top.x + Math.cos(a) * len, top.y + len * 0.34,
      );
      ctx.stroke();
    }
  }
}

function runwayPoint(runway, along, across, y) {
  const sin = Math.sin(runway.heading), cos = Math.cos(runway.heading);
  return {
    x: runway.x + along * sin + across * cos,
    y,
    z: runway.z + along * cos - across * sin,
  };
}

function drawRunway(ctx, camera, world, time) {
  const r = world.runway;
  const corners = [
    runwayPoint(r, -r.halfLength, -r.halfWidth, r.alt),
    runwayPoint(r, -r.halfLength, r.halfWidth, r.alt),
    runwayPoint(r, r.halfLength, r.halfWidth, r.alt),
    runwayPoint(r, r.halfLength, -r.halfWidth, r.alt),
  ].map((p) => camera.project(p));
  if (corners.some((p) => !p)) return;
  const poly = (pts, fill) => {
    if (pts.some((p) => !p)) return;
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // Apron and strip.
  poly([
    runwayPoint(r, -r.halfLength - 26, -r.halfWidth - 30, r.alt - 0.4),
    runwayPoint(r, -r.halfLength - 26, r.halfWidth + 30, r.alt - 0.4),
    runwayPoint(r, r.halfLength + 26, r.halfWidth + 30, r.alt - 0.4),
    runwayPoint(r, r.halfLength + 26, -r.halfWidth - 30, r.alt - 0.4),
  ].map((p) => camera.project(p)), '#7a5c48');
  poly(corners, '#33313d');
  // Centreline dashes and threshold bars.
  ctx.fillStyle = 'rgba(245,240,225,0.92)';
  for (let along = -r.halfLength + 34; along < r.halfLength - 20; along += 44) {
    const a = camera.project(runwayPoint(r, along, -1.6, r.alt + 0.15));
    const b = camera.project(runwayPoint(r, along, 1.6, r.alt + 0.15));
    const c = camera.project(runwayPoint(r, along + 22, 1.6, r.alt + 0.15));
    const d = camera.project(runwayPoint(r, along + 22, -1.6, r.alt + 0.15));
    if (a && b && c && d) poly([a, b, c, d], 'rgba(245,240,225,0.92)');
  }
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const along = end * (r.halfLength - 16);
      const a = camera.project(runwayPoint(r, along - end * 16, i * 6.4 - 1.8, r.alt + 0.15));
      const b = camera.project(runwayPoint(r, along - end * 16, i * 6.4 + 1.8, r.alt + 0.15));
      const c = camera.project(runwayPoint(r, along, i * 6.4 + 1.8, r.alt + 0.15));
      const d = camera.project(runwayPoint(r, along, i * 6.4 - 1.8, r.alt + 0.15));
      if (a && b && c && d) poly([a, b, c, d], 'rgba(245,240,225,0.95)');
    }
  }
  // Edge lights, approach lights, PAPI.
  const light = (p, color, size) => {
    if (!p) return;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  for (let along = -r.halfLength; along <= r.halfLength; along += 40) {
    for (const side of [-1, 1]) {
      const p = camera.project(runwayPoint(r, along, side * (r.halfWidth + 3), r.alt + 1.2));
      if (p) light(p, '#ffd98a', clamp(2.6 * p.scale, 1.2, 5));
    }
  }
  for (let i = 1; i <= 6; i++) {
    const p = camera.project(runwayPoint(r, -r.halfLength - i * 34, 0, r.alt + 1));
    if (p) light(p, i % 2 ? '#ffffff' : '#7df0ff', clamp(3 * p.scale, 1.2, 5.5));
  }
  for (let i = 0; i < 4; i++) {
    const p = camera.project(runwayPoint(r, -r.halfLength + 70, -r.halfWidth - 12 - i * 7, r.alt + 1.4));
    if (p) light(p, i < 2 ? '#ffffff' : '#ff5040', clamp(3 * p.scale, 1.2, 5));
  }
  // A little terminal hut with lit windows and a windsock.
  const hutBase = camera.project(runwayPoint(r, 60, r.halfWidth + 52, r.alt));
  if (hutBase && hutBase.scale > 0.12) {
    const s = hutBase.scale;
    ctx.fillStyle = '#4a3040';
    ctx.fillRect(hutBase.x - 26 * s, hutBase.y - 17 * s, 52 * s, 17 * s);
    ctx.fillStyle = '#2c1e30';
    ctx.beginPath();
    ctx.moveTo(hutBase.x - 30 * s, hutBase.y - 17 * s);
    ctx.lineTo(hutBase.x, hutBase.y - 27 * s);
    ctx.lineTo(hutBase.x + 30 * s, hutBase.y - 17 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 4; i++) ctx.fillRect(hutBase.x - 20 * s + i * 12 * s, hutBase.y - 12 * s, 6 * s, 7 * s);
  }
  const sockBase = camera.project(runwayPoint(r, -120, r.halfWidth + 34, r.alt));
  const sockTop = camera.project(runwayPoint(r, -120, r.halfWidth + 34, r.alt + 17));
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e2d4';
    ctx.lineWidth = Math.max(1, 1.4 * sockTop.scale);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flutter = Math.sin(time * 6) * 2 * sockTop.scale;
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 15 * sockTop.scale, sockTop.y + 2.4 * sockTop.scale + flutter);
    ctx.lineTo(sockTop.x + 15 * sockTop.scale, sockTop.y + 5.4 * sockTop.scale + flutter);
    ctx.lineTo(sockTop.x, sockTop.y + 4.6 * sockTop.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawRings(ctx, camera, world, game, time) {
  const rings = [...world.rings].sort((a, b) =>
    Math.hypot(b.x - game.plane.x, b.z - game.plane.z) -
    Math.hypot(a.x - game.plane.x, a.z - game.plane.z));
  for (const ring of rings) {
    if (ring.state === 'passed' || ring.state === 'missed') {
      if (game.plane.z - ring.z > 260) continue;
    }
    const centre = camera.project(ring);
    if (!centre) continue;
    // Ring plane faces back down the course.
    const tangent = Math.atan2(
      (Math.sin((ring.z + 60) * 0.00085) - Math.sin((ring.z - 60) * 0.00085)) * 420,
      120,
    );
    const ux = Math.cos(tangent), uz = -Math.sin(tangent);
    const pts = [];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const p = camera.project({
        x: ring.x + ux * Math.cos(a) * ring.radius,
        y: ring.y + Math.sin(a) * ring.radius,
        z: ring.z + uz * Math.cos(a) * ring.radius,
      });
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    const isNext = ring.state === 'next';
    const color = ring.state === 'passed' ? '110,255,170'
      : ring.state === 'missed' ? '255,90,80'
      : isNext ? '255,190,70' : '90,225,220';
    const alpha = ring.state === 'waiting' ? 0.5 : 0.95;
    // Beacon column on the next ring so it reads from far off.
    if (isNext) {
      const top = camera.project({ x: ring.x, y: ring.y + 340, z: ring.z });
      const bottom = camera.project({ x: ring.x, y: 0, z: ring.z });
      if (top && bottom) {
        const beam = ctx.createLinearGradient(0, top.y, 0, bottom.y);
        beam.addColorStop(0, 'rgba(255,190,70,0)');
        beam.addColorStop(0.55, 'rgba(255,190,70,0.16)');
        beam.addColorStop(1, 'rgba(255,190,70,0.02)');
        ctx.fillStyle = beam;
        const bw = Math.max(3, ring.radius * centre.scale * 0.5);
        ctx.fillRect(centre.x - bw / 2, top.y, bw, bottom.y - top.y);
      }
    }
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = `rgba(${color},${isNext ? 0.13 + 0.05 * Math.sin(time * 4) : 0.05})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(${color},${alpha})`;
    ctx.lineWidth = clamp(ring.radius * centre.scale * 0.09, 1.6, 13);
    ctx.shadowColor = `rgba(${color},0.95)`;
    ctx.shadowBlur = isNext ? 22 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Rotating tick marks around the rim.
    ctx.strokeStyle = `rgba(255,246,225,${alpha})`;
    ctx.lineWidth = clamp(ring.radius * centre.scale * 0.045, 1, 6);
    for (let i = 0; i < 8; i++) {
      const idx = Math.floor(((i / 8 + time * 0.05 + ring.spin) % 1) * 44);
      const p = pts[idx];
      const dx = p.x - centre.x, dy = p.y - centre.y;
      const l = Math.hypot(dx, dy) || 1;
      ctx.beginPath();
      ctx.moveTo(p.x - (dx / l) * 7 * centre.scale, p.y - (dy / l) * 7 * centre.scale);
      ctx.lineTo(p.x + (dx / l) * 7 * centre.scale, p.y + (dy / l) * 7 * centre.scale);
      ctx.stroke();
    }
    // Ring number at the top of the rim.
    const labelSize = clamp(30 * centre.scale, 0, 34);
    if (labelSize > 9) {
      ctx.font = `800 ${labelSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,246,225,${alpha})`;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 6;
      ctx.fillText(String(ring.index + 1), centre.x, centre.y - ring.radius * centre.scale - 8);
      ctx.shadowBlur = 0;
    }
  }
}

function drawBirds(ctx, camera, plane, time) {
  ctx.strokeStyle = 'rgba(30,16,34,0.8)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let flock = 0; flock < 2; flock++) {
    const bx = plane.x + Math.sin(time * 0.05 + flock * 3) * 700 + flock * 500 - 300;
    const bz = plane.z + 900 + flock * 700 - ((time * 14 + flock * 900) % 1800);
    const by = plane.y + 90 + flock * 60;
    for (let i = 0; i < 7; i++) {
      const p = camera.project({
        x: bx + (i - 3) * 26 + Math.abs(i - 3) * 8,
        y: by + Math.abs(i - 3) * 7 + Math.sin(time * 2 + i) * 2,
        z: bz + Math.abs(i - 3) * 20,
      });
      if (!p) continue;
      const s = clamp(9 * p.scale, 2, 12);
      const flap = Math.sin(time * 9 + i * 1.3) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap);
      ctx.quadraticCurveTo(p.x - s * 0.4, p.y + s * 0.25, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.4, p.y + s * 0.25, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
}

function drawParticles(ctx, camera, particles) {
  for (const pt of particles) {
    const p = camera.project(pt);
    if (!p) continue;
    const t = pt.life / pt.maxLife;
    ctx.globalAlpha = Math.max(0, t) * (pt.alpha ?? 0.8);
    ctx.fillStyle = pt.color;
    const r = Math.min(13, Math.max(0.6, pt.size * p.scale * (1.6 - t)));
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The hero: a cream-and-coral bush seaplane on floats, seen from behind and
// slightly above, banking with the roll, prop a spinning blur.
export function drawSeaplane(ctx, w, h, game, time) {
  const plane = game.plane;
  const cx = w / 2;
  const cy = h * 0.60 - plane.pitch * h * 0.10;
  const s = Math.min(w, h) / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.82);
  ctx.scale(s, s);

  // Soft shadow blob is drawn on the sea elsewhere; here the airframe.
  const cream = ctx.createLinearGradient(0, -60, 0, 70);
  cream.addColorStop(0, '#fff2dc');
  cream.addColorStop(0.55, '#f3d9ae');
  cream.addColorStop(1, '#c98d5f');

  // Tailplane and fin.
  ctx.fillStyle = '#e8604c';
  ctx.beginPath();
  ctx.moveTo(-78, 26); ctx.lineTo(78, 26); ctx.lineTo(58, 40); ctx.lineTo(-58, 40);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 30); ctx.lineTo(0, -34); ctx.lineTo(9, 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(1, -8, 5.5, 0, Math.PI * 2); ctx.fill();

  // Main wing (high wing, slight dihedral).
  const wing = ctx.createLinearGradient(-215, 0, 215, 0);
  wing.addColorStop(0, '#d94f3d');
  wing.addColorStop(0.5, '#f6e3c0');
  wing.addColorStop(1, '#d94f3d');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-218, -6); ctx.lineTo(-52, -26); ctx.lineTo(52, -26); ctx.lineTo(218, -6);
  ctx.lineTo(206, 8); ctx.lineTo(52, -8); ctx.lineTo(-52, -8); ctx.lineTo(-206, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,30,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Wing struts.
  ctx.strokeStyle = '#8a5a3c';
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 118, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 84, -14); ctx.stroke();
  }
  // Nav lights: red left, green right, strobing white tail.
  const strobe = (time % 1.1) < 0.07;
  for (const [x, color] of [[-214, '#ff4040'], [214, '#40ff90']]) {
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, 0, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (strobe) {
    ctx.save();
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 34, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Fuselage.
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-34, 44);
  ctx.quadraticCurveTo(-40, -6, -27, -34);
  ctx.quadraticCurveTo(0, -48, 27, -34);
  ctx.quadraticCurveTo(40, -6, 34, 44);
  ctx.quadraticCurveTo(0, 58, -34, 44);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,30,0.4)';
  ctx.lineWidth = 1.6; ctx.stroke();
  // Coral cheatline.
  ctx.fillStyle = '#e8604c';
  ctx.beginPath();
  ctx.moveTo(-36, 22); ctx.quadraticCurveTo(0, 34, 36, 22);
  ctx.lineTo(34, 36); ctx.quadraticCurveTo(0, 48, -34, 36);
  ctx.closePath(); ctx.fill();
  // Canopy glass with sunset reflection and lit instrument glow inside.
  const glass = ctx.createLinearGradient(0, -44, 0, 6);
  glass.addColorStop(0, '#ffe0b0');
  glass.addColorStop(0.45, '#7a4a63');
  glass.addColorStop(1, '#2c3550');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-24, 4);
  ctx.quadraticCurveTo(-26, -30, 0, -40);
  ctx.quadraticCurveTo(26, -30, 24, 4);
  ctx.quadraticCurveTo(0, 12, -24, 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(140,255,220,0.85)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(-13.5 + i * 9, -2, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,240,210,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, 8); ctx.stroke();

  // Floats and their struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#7a4a30';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(side * 22, 40); ctx.lineTo(side * 52, 78); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 8, 48); ctx.lineTo(side * 52, 78); ctx.stroke();
    const floatGrad = ctx.createLinearGradient(0, 72, 0, 100);
    floatGrad.addColorStop(0, '#f6e3c0');
    floatGrad.addColorStop(1, '#b06a42');
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(side * 52 - 13, 82);
    ctx.quadraticCurveTo(side * 52 - 14, 70, side * 52, 68);
    ctx.quadraticCurveTo(side * 52 + 14, 70, side * 52 + 13, 82);
    ctx.quadraticCurveTo(side * 52 + 10, 98, side * 52, 99);
    ctx.quadraticCurveTo(side * 52 - 10, 98, side * 52 - 13, 82);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8604c';
    ctx.fillRect(side * 52 - 13, 84, 26, 5);
  }
  // Water rudders.
  ctx.fillStyle = '#8a5a3c';
  ctx.fillRect(-56, 96, 7, 12);
  ctx.fillRect(49, 96, 7, 12);

  // Propeller blur disc ahead of the nose (peeking around the fuselage).
  const propR = 58;
  ctx.save();
  ctx.translate(0, -16);
  ctx.scale(1, 0.96);
  const disc = ctx.createRadialGradient(0, 0, 6, 0, 0, propR);
  disc.addColorStop(0, 'rgba(40,26,30,0)');
  disc.addColorStop(0.78, 'rgba(40,26,30,0.10)');
  disc.addColorStop(0.97, 'rgba(40,26,30,0.34)');
  disc.addColorStop(1, 'rgba(40,26,30,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(0, 0, propR, 0, Math.PI * 2); ctx.fill();
  const spin = time * (14 + plane.throttle * 46);
  ctx.strokeStyle = 'rgba(30,20,26,0.55)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.lineTo(Math.cos(a) * (propR - 4), Math.sin(a) * (propR - 4));
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// Cockpit view: pillars, a lit instrument panel with live gauges, the yoke,
// and the nose with its prop arc over the sunset.
export function drawCockpit(ctx, w, h, game, time) {
  const plane = game.plane;
  const s = Math.min(w, h) / 720;
  // Nose and prop.
  ctx.save();
  ctx.translate(w / 2, h * 0.66);
  ctx.rotate(-plane.roll * 0.25);
  ctx.scale(s, s);
  const propR = 150;
  const disc = ctx.createRadialGradient(0, -60, 10, 0, -60, propR);
  disc.addColorStop(0, 'rgba(40,26,30,0)');
  disc.addColorStop(0.9, 'rgba(40,26,30,0.10)');
  disc.addColorStop(0.99, 'rgba(40,26,30,0.30)');
  disc.addColorStop(1, 'rgba(40,26,30,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(0, -60, propR, 0, Math.PI * 2); ctx.fill();
  const spin = time * (14 + plane.throttle * 46);
  ctx.strokeStyle = 'rgba(30,20,26,0.5)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 18, -60 + Math.sin(a) * 18);
    ctx.lineTo(Math.cos(a) * (propR - 6), -60 + Math.sin(a) * (propR - 6));
    ctx.stroke();
  }
  const nose = ctx.createLinearGradient(0, -110, 0, 30);
  nose.addColorStop(0, '#f6e3c0');
  nose.addColorStop(1, '#b06a42');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(-52, 40);
  ctx.quadraticCurveTo(-46, -70, 0, -96);
  ctx.quadraticCurveTo(46, -70, 52, 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8604c';
  ctx.fillRect(-50, -6, 100, 12);
  ctx.restore();

  // Windscreen pillars and glareshield.
  ctx.fillStyle = '#241722';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.16, 0); ctx.lineTo(w * 0.055, h); ctx.lineTo(0, h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.84, 0); ctx.lineTo(w * 0.945, h); ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  ctx.fillStyle = '#1c1119';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.80);
  ctx.quadraticCurveTo(w / 2, h * 0.735, w, h * 0.80);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,120,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.80);
  ctx.quadraticCurveTo(w / 2, h * 0.735, w, h * 0.80);
  ctx.stroke();

  // Lit gauges on the panel.
  const gauges = [
    { label: 'SPD kt', value: Math.round(plane.speed * 1.12), frac: plane.speed / 175 },
    { label: 'ALT ft', value: Math.round(plane.y * 6), frac: plane.y / 620 },
    { label: 'HDG', value: Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360), frac: (((plane.heading * 180 / Math.PI) % 360) + 360) % 360 / 360 },
    { label: 'V/S', value: Math.round(plane.vs * 6), frac: 0.5 + plane.vs / 90 },
    { label: 'THR %', value: Math.round(plane.throttle * 100), frac: plane.throttle },
  ];
  gauges.forEach((g, i) => {
    const gx = w * (0.30 + i * 0.10);
    const gy = h * 0.905;
    const r = h * 0.052;
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#120d16'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,140,0.8)';
    ctx.lineWidth = 2; ctx.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(255,225,190,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * r * 0.8, gy + Math.sin(a) * r * 0.8);
      ctx.lineTo(gx + Math.cos(a) * r * 0.93, gy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(g.frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,170,60,0.9)';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * r * 0.78, gy + Math.sin(na) * r * 0.78);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe9c9';
    ctx.font = `700 ${Math.max(11, r * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(g.value), gx, gy + r * 0.52);
    ctx.font = `600 ${Math.max(9, r * 0.26)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,217,160,0.85)';
    ctx.fillText(g.label, gx, gy + r * 1.28);
  });
  // Yoke.
  ctx.save();
  ctx.translate(w / 2, h * 0.99);
  ctx.rotate(-plane.roll * 0.7);
  ctx.strokeStyle = '#0f0a12';
  ctx.lineWidth = h * 0.016;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.055, 0);
  ctx.quadraticCurveTo(0, -h * 0.045, w * 0.055, 0);
  ctx.stroke();
  ctx.restore();
}
