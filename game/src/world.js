// Ember Archipelago world: a seeded chain of volcanic islands in a teal sea,
// a winding course of glowing rings between them, and a lit runway on the
// final island. Everything is procedural; the same seed builds the same world.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const COURSE = {
  rings: 10,
  firstRingZ: 620,
  ringSpacing: 470,
  ringRadius: 46,
  runwayZ: 5850,
  runwayAlt: 26,
  runwayHalfWidth: 26,
  runwayHalfLength: 260,
};

// The course centreline the rings sit on: a lazy S-curve down the chain.
export function courseX(z) {
  return Math.sin(z * 0.00085) * 420 + Math.sin(z * 0.00031 + 1.7) * 260;
}
export function courseAlt(z) {
  return 150 + Math.sin(z * 0.0011 + 0.6) * 55;
}

export function buildWorld(seed) {
  const rand = mulberry32(seed);
  const islands = [];

  // Flanking islands: dark basalt cones with lava seams, kept off the course
  // line so the run is flyable but threading between them still feels close.
  for (let i = 0; i < 46; i++) {
    const z = -500 + rand() * 7400;
    const side = rand() < 0.5 ? -1 : 1;
    const offset = 330 + rand() * 1150;
    const x = courseX(z) + side * offset;
    const radius = 150 + rand() * 300;
    const height = 34 + rand() * rand() * 175;
    islands.push(makeIsland(rand, x, z, radius, height));
  }
  // A few low islets near the line for spray-level drama.
  for (let i = 0; i < 14; i++) {
    const z = 200 + rand() * 5600;
    const side = rand() < 0.5 ? -1 : 1;
    const x = courseX(z) + side * (215 + rand() * 130);
    islands.push(makeIsland(rand, x, z, 80 + rand() * 90, 14 + rand() * 30));
  }
  // The runway island: broad, flat-topped, at the end of the chain.
  const runway = {
    x: courseX(COURSE.runwayZ), z: COURSE.runwayZ,
    alt: COURSE.runwayAlt,
    halfWidth: COURSE.runwayHalfWidth,
    halfLength: COURSE.runwayHalfLength,
    heading: Math.atan2(courseX(COURSE.runwayZ + 200) - courseX(COURSE.runwayZ - 200), 400),
  };
  const home = makeIsland(rand, runway.x, runway.z + 40, 430, COURSE.runwayAlt);
  home.flat = true;
  islands.push(home);
  // Start lagoon islets behind the spawn.
  islands.push(makeIsland(rand, courseX(0) - 520, -260, 300, 90));
  islands.push(makeIsland(rand, courseX(0) + 640, 120, 360, 130));

  const rings = [];
  for (let i = 0; i < COURSE.rings; i++) {
    const z = COURSE.firstRingZ + i * COURSE.ringSpacing;
    rings.push({
      index: i,
      x: courseX(z), y: courseAlt(z), z,
      radius: COURSE.ringRadius - Math.min(10, i), // later rings a touch tighter
      state: 'waiting', // waiting | next | passed | missed
      spin: rand() * Math.PI * 2,
    });
  }
  rings[0].state = 'next';

  // Clouds: soft billboards scattered over the chain.
  const clouds = [];
  for (let i = 0; i < 60; i++) {
    clouds.push({
      x: courseX(i * 120) + (rand() - 0.5) * 2600,
      y: 300 + rand() * 260,
      z: -600 + rand() * 7600,
      scale: 90 + rand() * 190,
      shade: rand(),
    });
  }

  // Sea sparkle points, regenerated around the plane at render time from a
  // hash so the water glitters without storing an ocean.
  return { seed, islands, rings, runway, clouds };
}

function makeIsland(rand, x, z, radius, height) {
  const facets = 9 + Math.floor(rand() * 4);
  const rim = [];
  for (let i = 0; i < facets; i++) {
    const a = (i / facets) * Math.PI * 2;
    const wobble = 0.78 + rand() * 0.4;
    rim.push({
      x: x + Math.cos(a) * radius * wobble,
      z: z + Math.sin(a) * radius * wobble,
      y: -4 + rand() * 7,
    });
  }
  const seams = [];
  const seamCount = height > 70 ? 2 + Math.floor(rand() * 3) : (rand() < 0.5 ? 1 : 0);
  for (let i = 0; i < seamCount; i++) {
    seams.push({ angle: rand() * Math.PI * 2, wobble: rand() * 10, width: 1.5 + rand() * 2.5 });
  }
  const palms = [];
  const palmCount = Math.floor(rand() * 7);
  for (let i = 0; i < palmCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = radius * (0.55 + rand() * 0.35);
    palms.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, lean: (rand() - 0.5) * 0.7, h: 15 + rand() * 13 });
  }
  return {
    x, z, radius, height, rim, seams, palms,
    peakX: x + (rand() - 0.5) * radius * 0.3,
    peakZ: z + (rand() - 0.5) * radius * 0.3,
    tone: rand(),
    flat: false,
  };
}

// Terrain height under a point, for collision and the radar altimeter.
export function terrainHeight(world, x, z) {
  let best = 0; // sea level
  for (const isl of world.islands) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    const r = isl.radius;
    if (d2 > r * r) continue;
    const d = Math.sqrt(d2) / r;
    const h = isl.flat
      ? isl.height * Math.min(1, Math.max(0, (1 - d) * 3.2))
      : isl.height * Math.pow(1 - d, 1.35);
    if (h > best) best = h;
  }
  return best;
}

// Is the point over the runway strip? Returns strip coordinates or null.
export function runwayLocal(world, x, z) {
  const r = world.runway;
  const dx = x - r.x, dz = z - r.z;
  const sin = Math.sin(r.heading), cos = Math.cos(r.heading);
  const along = dx * sin + dz * cos;
  const across = dx * cos - dz * sin;
  if (Math.abs(along) <= r.halfLength && Math.abs(across) <= r.halfWidth) {
    return { along, across };
  }
  return null;
}
