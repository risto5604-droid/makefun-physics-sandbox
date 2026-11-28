// SpanLab physics core: verlet points and distance links.
// A point is a small mass with a previous position (verlet integration).
// A link holds two points apart at a rest length; when it is stretched too
// far past its break strain it snaps, which is how bridges collapse here.

export const GRAVITY = 900; // px per second squared
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const GROUND_Y = 620;
export const GAP_LEFT = 560;
export const GAP_RIGHT = 720;
export const RIVER_Y = 700; // water surface inside the gap

export function groundHeightAt(x) {
  if (x > GAP_LEFT && x < GAP_RIGHT) return WORLD_H + 80; // open gap: river below
  return GROUND_Y;
}

export function inWater(x, y) {
  return x > GAP_LEFT && x < GAP_RIGHT && y > RIVER_Y;
}

export class Point {
  constructor(x, y, opts = {}) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.mass = opts.mass ?? 1;
    this.invMass = this.mass > 0 ? 1 / this.mass : 0;
    this.fixed = !!opts.fixed;
    if (this.fixed) this.invMass = 0;
    this.radius = opts.radius ?? 4;
    this.kind = opts.kind ?? 'joint'; // joint | ball | wheel-hub | wheel-rim
    this.wheel = opts.wheel ?? null; // back-reference for rim points
    this.id = Point.nextId++;
  }
}
Point.nextId = 1;

export class Link {
  constructor(a, b, opts = {}) {
    this.a = a;
    this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.kind = opts.kind ?? 'beam'; // beam | strut | spoke | rim | cable
    this.stiffness = opts.stiffness ?? 1;
    // strain at which the link snaps. Beams are tough, struts snap sooner.
    this.breakStrain = opts.breakStrain ?? 0.18;
    this.broken = false;
    this.strain = 0; // signed geometric stretch, updated every step
    this.stress = 0; // constraint load: mean correction (px) per solve, per step
    this.loadAcc = 0;
    this.maxStrain = 0;
    this.id = Link.nextId++;
  }
  get length() {
    return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y);
  }
}
Link.nextId = 1;

export class PhysicsWorld {
  constructor() {
    this.points = [];
    this.links = [];
    this.brokenCount = 0;
    this.onBreak = null; // (link) => void, set by the game for sound + score
    this.time = 0;
  }

  addPoint(p) {
    this.points.push(p);
    return p;
  }

  addLink(l) {
    this.links.push(l);
    return l;
  }

  removePoint(p) {
    this.links = this.links.filter((l) => l.a !== p && l.b !== p);
    this.points = this.points.filter((q) => q !== p);
  }

  removeLinksNear(x, y, r) {
    const hit = this.links.filter((l) => {
      const mx = (l.a.x + l.b.x) / 2;
      const my = (l.a.y + l.b.y) / 2;
      return Math.hypot(mx - x, my - y) < r;
    });
    for (const l of hit) this.breakLink(l, true);
    return hit.length;
  }

  breakLink(l, silent = false) {
    if (l.broken) return;
    l.broken = true;
    this.brokenCount++;
    this.links = this.links.filter((x) => x !== l);
    if (!silent && this.onBreak) this.onBreak(l);
  }

  pointAt(x, y, r = 14) {
    let best = null;
    let bestD = r;
    for (const p of this.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  step(dt) {
    this.time += dt;
    const sub = 2;
    const h = dt / sub;
    for (const l of this.links) l.loadAcc = 0;
    for (let s = 0; s < sub; s++) {
      this.integrate(h);
      for (let i = 0; i < 3; i++) this.solveLinks();
      this.collide();
    }
    this.updateStrain();
  }

  integrate(h) {
    for (const p of this.points) {
      if (p.fixed) continue;
      const vx = (p.x - p.px) * 0.999;
      const vy = (p.y - p.py) * 0.999;
      p.px = p.x;
      p.py = p.y;
      let ax = 0;
      let ay = GRAVITY;
      if (inWater(p.x, p.y)) {
        // River water: heavy drag and a little buoyancy, so wreckage drifts.
        ay = GRAVITY * 0.25;
        p.x += vx * 0.86;
        p.y += vy * 0.86 + ay * h * h;
        continue;
      }
      p.x += vx + ax * h * h;
      p.y += vy + ay * h * h;
    }
  }

  solveLinks() {
    for (const l of this.links) {
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - l.rest) / d;
      const w = l.a.invMass + l.b.invMass;
      if (w === 0) continue;
      const k = l.stiffness;
      const ox = dx * diff * k * 0.5;
      const oy = dy * diff * k * 0.5;
      l.loadAcc += Math.hypot(ox, oy);
      l.a.x += (ox * l.a.invMass) / w;
      l.a.y += (oy * l.a.invMass) / w;
      l.b.x -= (ox * l.b.invMass) / w;
      l.b.y -= (oy * l.b.invMass) / w;
    }
  }

  collide() {
    for (const p of this.points) {
      if (p.fixed) continue;
      const g = groundHeightAt(p.x);
      if (p.y + p.radius > g) {
        p.y = g - p.radius;
        // ground friction: kill most horizontal drift on contact
        const vx = p.x - p.px;
        p.px = p.x - vx * 0.4;
      }
      if (p.x < p.radius) {
        p.x = p.radius;
      } else if (p.x > WORLD_W - p.radius) {
        p.x = WORLD_W - p.radius;
      }
      if (p.y < p.radius) p.y = p.radius;
    }
    // Ball-to-ball push-apart so dropped loads pile instead of merging.
    const balls = this.points.filter((p) => p.kind === 'ball');
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius;
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
    // Balls rest ON beams: a ball pressing a link pushes the link's ends
    // down a little, so a dropped load really strains the bridge (and the
    // stress colours show it) instead of falling straight through.
    for (const ball of balls) {
      for (const l of this.links) {
        if (l.kind !== 'beam' && l.kind !== 'strut') continue;
        const ax = l.a.x;
        const ay = l.a.y;
        const bx = l.b.x;
        const by = l.b.y;
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 0.0001;
        let t = ((ball.x - ax) * dx + (ball.y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        const ox = ball.x - cx;
        const oy = ball.y - cy;
        const d = Math.hypot(ox, oy);
        if (d > 0.001 && d < ball.radius) {
          const push = ball.radius - d;
          const nx = ox / d;
          const ny = oy / d;
          ball.x += nx * push;
          ball.y += ny * push;
          // The ball's weight presses the link: add downward velocity to
          // the link's joints, so the constraints must carry the load and
          // the stress display (and snapping) reflect it.
          const weight = ball.mass * 0.06;
          l.a.py -= weight;
          l.b.py -= weight;
          // Press the link's joints down along the push direction.
          const w = l.a.invMass + l.b.invMass;
          if (w > 0) {
            const shove = push * 0.25;
            l.a.x -= (nx * shove * l.a.invMass) / w;
            l.a.y -= (ny * shove * l.a.invMass) / w;
            l.b.x -= (nx * shove * l.b.invMass) / w;
            l.b.y -= (ny * shove * l.b.invMass) / w;
          }
        }
      }
    }
  }

  updateStrain() {
    for (const l of this.links) {
      const s = (l.length - l.rest) / l.rest;
      l.strain = s;
      // Mean correction per constraint solve: how hard this link is working.
      // A resting truss sits near 0.05; a deck under a 500 kg crate reads
      // about 0.27. Links snap when the load passes their break point.
      l.stress = l.loadAcc / 6;
      const a = Math.abs(s);
      if (a > l.maxStrain) l.maxStrain = a;
      if (a > l.breakStrain || l.stress > l.breakStrain * 8) this.breakLink(l);
    }
  }

  // Spin every motor wheel: steer each rim point's tangential velocity
  // toward a target rolling speed, never adding speed without limit
  // (adding a fixed shove every frame would spin the wheel up until it
  // tears itself apart).
  driveWheels(direction, power) {
    const target = direction * 110; // px per second along the ground
    for (const p of this.points) {
      if (p.kind !== 'wheel-rim' || !p.wheel) continue;
      const w = p.wheel;
      const dx = p.x - w.hub.x;
      const dy = p.y - w.hub.y;
      const d = Math.hypot(dx, dy) || 1;
      // tangent direction (perpendicular to the spoke)
      const tx = -dy / d;
      const ty = dx / d;
      const vx = (p.x - p.px) * 60;
      const vy = (p.y - p.py) * 60;
      const tv = vx * tx + vy * ty; // current tangential speed, px/s
      const dv = Math.max(-power * 30, Math.min(power * 30, target - tv)) / 60;
      p.px -= tx * dv;
      p.py -= ty * dv;
    }
  }

  clear() {
    this.points = [];
    this.links = [];
    this.brokenCount = 0;
    this.time = 0;
  }

  get aliveLinks() {
    return this.links.length;
  }
}
