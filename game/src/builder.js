// SpanLab builder: tools, demo scenes and the bridge challenge.
// The player builds with beams, struts, wheels, balls and anchors, then
// proves the build in Stress Test: a crate is dropped on it and the score
// is the heaviest load the structure survives without snapping.

import { Point, Link, GROUND_Y, GAP_LEFT, GAP_RIGHT } from './physics.js';

export const TOOLS = [
  { id: 'beam', key: '1', name: 'Beam', hint: 'drag joint to joint' },
  { id: 'strut', key: '2', name: 'Strut', hint: 'light steel rod' },
  { id: 'wheel', key: '3', name: 'Wheel', hint: 'click to place, motorised' },
  { id: 'ball', key: '4', name: 'Ball', hint: 'click to drop' },
  { id: 'anchor', key: '5', name: 'Anchor', hint: 'pin a joint in place' },
  { id: 'grab', key: '6', name: 'Grab', hint: 'drag parts around' },
  { id: 'erase', key: '7', name: 'Eraser', hint: 'click a beam to remove' },
];

const BEAM_BREAK = 0.16;
const STRUT_BREAK = 0.11;

export function snapPoint(world, x, y) {
  // Snap to an existing joint when close, so beams connect cleanly.
  const near = world.pointAt(x, y, 18);
  if (near) return near;
  const p = new Point(x, y, { radius: 5 });
  world.addPoint(p);
  return p;
}

export function addBeam(world, ax, ay, bx, by) {
  const a = snapPoint(world, ax, ay);
  const b = snapPoint(world, bx, by);
  if (a === b) return null;
  if (world.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return null;
  return world.addLink(new Link(a, b, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
}

export function addStrut(world, ax, ay, bx, by) {
  const a = snapPoint(world, ax, ay);
  const b = snapPoint(world, bx, by);
  if (a === b) return null;
  if (world.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return null;
  return world.addLink(new Link(a, b, { kind: 'strut', stiffness: 0.9, breakStrain: STRUT_BREAK }));
}

export function addWheel(world, x, y) {
  const r = 26;
  const hub = new Point(x, y, { radius: 6, kind: 'wheel-hub', mass: 2 });
  world.addPoint(hub);
  const rim = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const p = new Point(x + Math.cos(a) * r, y + Math.sin(a) * r, {
      radius: 5,
      kind: 'wheel-rim',
      mass: 0.6,
    });
    p.wheel = { hub };
    world.addPoint(p);
    rim.push(p);
    world.addLink(new Link(hub, p, { kind: 'spoke', stiffness: 1, breakStrain: 0.5 }));
  }
  for (let i = 0; i < n; i++) {
    world.addLink(new Link(rim[i], rim[(i + 1) % n], { kind: 'rim', stiffness: 1, breakStrain: 0.5 }));
  }
  return hub;
}

export function addBall(world, x, y, mass = 2) {
  const p = new Point(x, y, { radius: 14, kind: 'ball', mass });
  world.addPoint(p);
  return p;
}

export function addAnchor(world, x, y) {
  const p = world.pointAt(x, y, 20);
  if (p) {
    p.fixed = true;
    p.invMass = 0;
    p.kind = 'joint';
    return p;
  }
  const q = new Point(x, y, { fixed: true, radius: 6 });
  world.addPoint(q);
  return q;
}

// ---- the challenge: span the river gap ----

export class Challenge {
  constructor(world) {
    this.world = world;
    this.level = 0; // loads survived
    this.loadKg = 0;
    this.bestLoadKg = 0;
    this.loadsDropped = 0;
    this.state = 'idle'; // idle | waiting | passed | failed
    this.waitUntil = 0;
    this.message = 'Build a bridge across the river, then drop the load.';
  }

  get spanPx() {
    return GAP_RIGHT - GAP_LEFT;
  }

  // Is there a connected path of links from the left bank to the right bank?
  get bridged() {
    const w = this.world;
    const left = new Set();
    const start = w.points.filter((p) => p.x <= GAP_LEFT + 2 && p.y >= GROUND_Y - 40);
    if (start.length === 0) return false;
    const adj = new Map();
    for (const l of w.links) {
      if (!adj.has(l.a)) adj.set(l.a, []);
      if (!adj.has(l.b)) adj.set(l.b, []);
      adj.get(l.a).push(l.b);
      adj.get(l.b).push(l.a);
    }
    const queue = [...start];
    for (const p of queue) left.add(p);
    while (queue.length) {
      const p = queue.pop();
      for (const q of adj.get(p) ?? []) {
        if (!left.has(q)) {
          left.add(q);
          queue.push(q);
        }
      }
    }
    return w.points.some((p) => left.has(p) && p.x >= GAP_RIGHT - 2 && p.y >= GROUND_Y - 40);
  }

  dropLoad() {
    const kg = 100 + this.level * 100;
    this.loadKg = kg;
    this.loadsDropped++;
    const cx = (GAP_LEFT + GAP_RIGHT) / 2;
    const ball = addBall(this.world, cx, 180, 2 + this.level * 2);
    ball.radius = 16 + this.level * 2;
    this.state = 'waiting';
    this.waitUntil = this.world.time + 3.5;
    this.message = `Load ${kg} kg dropped — hold it!`;
    return ball;
  }

  update() {
    if (this.state !== 'waiting') return;
    if (this.world.time < this.waitUntil) return;
    if (this.bridged) {
      this.level++;
      this.bestLoadKg = Math.max(this.bestLoadKg, this.loadKg);
      this.state = 'passed';
      this.message = `HELD! Bridge survived ${this.loadKg} kg. Drop a heavier one!`;
    } else {
      this.state = 'failed';
      this.message = `COLLAPSED under ${this.loadKg} kg. Rebuild and try again.`;
    }
  }

  reset() {
    this.level = 0;
    this.loadKg = 0;
    this.bestLoadKg = 0;
    this.loadsDropped = 0;
    this.state = 'idle';
    this.message = 'Build a bridge across the river, then drop the load.';
  }
}

// ---- demo scenes (used by ?demo= for screenshots and first-time players) ----

function trussBridge(world, x0, x1, deckY, posts) {
  // A Warren-style truss: deck joints with alternating diagonals.
  const joints = [];
  for (let i = 0; i <= posts; i++) {
    const x = x0 + ((x1 - x0) * i) / posts;
    const top = new Point(x, deckY - 46, { radius: 5 });
    const bot = new Point(x, deckY, { radius: 5 });
    world.addPoint(top);
    world.addPoint(bot);
    joints.push({ top, bot });
    world.addLink(new Link(top, bot, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
    if (i > 0) {
      world.addLink(new Link(joints[i - 1].bot, bot, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
      world.addLink(new Link(joints[i - 1].top, top, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
      world.addLink(new Link(joints[i - 1].top, bot, { kind: 'strut', stiffness: 0.9, breakStrain: STRUT_BREAK }));
      world.addLink(new Link(joints[i - 1].bot, top, { kind: 'strut', stiffness: 0.9, breakStrain: STRUT_BREAK }));
    }
  }
  // Pin the end joints to the cliffs.
  joints[0].bot.fixed = true;
  joints[0].bot.invMass = 0;
  joints[0].top.fixed = true;
  joints[0].top.invMass = 0;
  joints[posts].bot.fixed = true;
  joints[posts].bot.invMass = 0;
  joints[posts].top.fixed = true;
  joints[posts].top.invMass = 0;
  return joints;
}

export function demoBridge(world) {
  // A working truss bridge already spanning the river, mid load-test.
  // The heavy crate presses the deck down so the stress colours show.
  trussBridge(world, GAP_LEFT - 30, GAP_RIGHT + 30, GROUND_Y, 3);
  addBall(world, 640, 240, 10).radius = 28; // the test crate, falling onto the deck
  addBall(world, 420, 200, 1.5);
  addBall(world, 880, 260, 1.5);
}

export function demoCollapse(world) {
  // A tall tower of beams on the left bank. The game knocks its base out
  // a moment after load, so the shot catches it mid-collapse.
  const base = [];
  let prev = null;
  for (let row = 0; row < 7; row++) {
    const y = GROUND_Y - row * 44;
    const a = new Point(300, y, { radius: 5 });
    const b = new Point(360, y, { radius: 5 });
    world.addPoint(a);
    world.addPoint(b);
    base.push(a, b);
    world.addLink(new Link(a, b, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
    if (prev) {
      world.addLink(new Link(prev[0], a, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
      world.addLink(new Link(prev[1], b, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
      world.addLink(new Link(prev[0], b, { kind: 'strut', stiffness: 0.9, breakStrain: STRUT_BREAK }));
      world.addLink(new Link(prev[1], a, { kind: 'strut', stiffness: 0.9, breakStrain: STRUT_BREAK }));
    }
    prev = [a, b];
  }
  // A heavy ball on top to drive the collapse once the base is kicked.
  const topBall = addBall(world, 330, GROUND_Y - 7 * 44 - 30, 6);
  topBall.radius = 22;
  addBall(world, 700, 240, 2);
  addBall(world, 950, 180, 2);
  return { base: base.slice(0, 2), tower: base }; // base joints to kick out; whole tower to topple
}

export function demoVehicle(world) {
  // A motor car on flat ground on the left bank, auto-driven toward the
  // river gap. Tough links: the car must survive its own drive.
  const TOUGH = 0.6;
  const w1 = addWheel(world, 320, GROUND_Y - 27);
  const w2 = addWheel(world, 410, GROUND_Y - 27);
  const c1 = new Point(310, GROUND_Y - 62, { radius: 5, mass: 1.5 });
  const c2 = new Point(420, GROUND_Y - 62, { radius: 5, mass: 1.5 });
  world.addPoint(c1);
  world.addPoint(c2);
  world.addLink(new Link(c1, c2, { kind: 'beam', stiffness: 1, breakStrain: TOUGH }));
  world.addLink(new Link(c1, w1, { kind: 'beam', stiffness: 1, breakStrain: TOUGH }));
  world.addLink(new Link(c2, w2, { kind: 'beam', stiffness: 1, breakStrain: TOUGH }));
  world.addLink(new Link(w1, w2, { kind: 'beam', stiffness: 1, breakStrain: TOUGH }));
  world.addLink(new Link(c1, w2, { kind: 'strut', stiffness: 0.9, breakStrain: TOUGH }));
  world.addLink(new Link(c2, w1, { kind: 'strut', stiffness: 0.9, breakStrain: TOUGH }));
  addBall(world, 900, 200, 1.5);
  return { w1, w2 };
}

export function demoBuild(world) {
  // A small finished starter build: a truss span plus a crane arm, with a
  // ball rolling on it — the "result of the player's construction".
  trussBridge(world, GAP_LEFT - 30, GAP_RIGHT + 30, GROUND_Y, 4);
  const a = new Point(240, GROUND_Y - 120, { fixed: true, radius: 6 });
  const b = new Point(330, GROUND_Y - 120, { radius: 5 });
  const c = new Point(285, GROUND_Y - 190, { radius: 5 });
  world.addPoint(a);
  world.addPoint(b);
  world.addPoint(c);
  world.addLink(new Link(a, b, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
  world.addLink(new Link(a, c, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
  world.addLink(new Link(b, c, { kind: 'beam', stiffness: 1, breakStrain: BEAM_BREAK }));
  addBall(world, 300, GROUND_Y - 220, 2);
  addBall(world, 640, 420, 3).radius = 18;
}
