// SpanLab main: game loop, mouse/keyboard input, toolbar wiring and the
// bridge challenge. The canvas is a fixed 1280x720 world scaled to the
// window; mouse positions are mapped back into world coordinates.

import { PhysicsWorld, WORLD_W, WORLD_H, GROUND_Y, GAP_LEFT, GAP_RIGHT } from './physics.js';
import {
  TOOLS,
  addBeam,
  addStrut,
  addWheel,
  addBall,
  addAnchor,
  Challenge,
  demoBridge,
  demoCollapse,
  demoVehicle,
  demoBuild,
} from './builder.js';
import { drawWorld } from './render.js';
import { sfx } from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const scoreEl = document.getElementById('score');
const toolbarEl = document.getElementById('toolbar');
const modeEl = document.getElementById('modebar');

const world = new PhysicsWorld();
const challenge = new Challenge(world);
let tool = 'beam';
let mode = 'build'; // build | test | drive
let showStress = true;
let dragging = null; // {x, y} start of a beam/strut drag
let grabbed = null;
let keys = {};
let collapseKick = null; // {at, joints} for the collapse demo
let autoDrive = 0; // -1 | 0 | 1, set by the vehicle demo
let muted = false;

world.onBreak = () => sfx.snap();

// ---- toolbar ----

function buildToolbar() {
  toolbarEl.innerHTML = '';
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool' + (t.id === tool ? ' active' : '');
    b.innerHTML = `<b>${t.name}</b><span>${t.key} · ${t.hint}</span>`;
    b.onclick = () => {
      tool = t.id;
      buildToolbar();
      sfx.place();
    };
    toolbarEl.appendChild(b);
  }
  const actions = [
    { id: 'load', label: 'Drop Load', sub: 'stress test' },
    { id: 'clear', label: 'Clear', sub: 'start over' },
    { id: 'demo', label: 'Demo Bridge', sub: 'sample build' },
    { id: 'mute', label: muted ? 'Sound: Off' : 'Sound: On', sub: 'toggle' },
  ];
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'tool action';
    b.innerHTML = `<b>${a.label}</b><span>${a.sub}</span>`;
    b.onclick = () => {
      if (a.id === 'load') dropLoad();
      if (a.id === 'clear') clearAll();
      if (a.id === 'demo') {
        clearAll();
        demoBridge(world);
        setMode('test');
      }
      if (a.id === 'mute') {
        muted = !muted;
        sfx.setMuted(muted);
        buildToolbar();
      }
    };
    toolbarEl.appendChild(b);
  }
}

function buildModes() {
  modeEl.innerHTML = '';
  const modes = [
    { id: 'build', label: 'Build', sub: 'place parts' },
    { id: 'test', label: 'Stress Test', sub: 'stress colours + load' },
    { id: 'drive', label: 'Drive', sub: '← → spin wheels' },
  ];
  for (const m of modes) {
    const b = document.createElement('button');
    b.className = 'mode' + (m.id === mode ? ' active' : '');
    b.innerHTML = `<b>${m.label}</b><span>${m.sub}</span>`;
    b.onclick = () => setMode(m.id);
    modeEl.appendChild(b);
  }
}

function setMode(m) {
  mode = m;
  showStress = m !== 'build' ? true : showStress;
  buildModes();
}

function dropLoad() {
  setMode('test');
  challenge.dropLoad();
  sfx.drop();
  updateScore();
}

function clearAll() {
  world.clear();
  challenge.reset();
  collapseKick = null;
  autoDrive = 0;
  updateScore();
}

function updateScore() {
  const bridged = challenge.bridged ? 'BRIDGED ✓' : 'no span yet';
  scoreEl.innerHTML =
    `<b>Bridge:</b> ${bridged} &nbsp;·&nbsp; <b>Best load held:</b> ${challenge.bestLoadKg} kg` +
    ` &nbsp;·&nbsp; <b>Loads dropped:</b> ${challenge.loadsDropped} &nbsp;·&nbsp; <b>Beams broken:</b> ${world.brokenCount}` +
    ` &nbsp;·&nbsp; <b>Parts:</b> ${world.points.length} joints / ${world.links.length} links`;
  statusEl.textContent = challenge.message;
}

// ---- input ----

function toWorld(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * WORLD_W,
    y: ((e.clientY - r.top) / r.height) * WORLD_H,
  };
}

canvas.addEventListener('mousedown', (e) => {
  const p = toWorld(e);
  if (tool === 'beam' || tool === 'strut') {
    dragging = p;
  } else if (tool === 'wheel') {
    addWheel(world, p.x, p.y);
    sfx.place();
  } else if (tool === 'ball') {
    addBall(world, p.x, p.y, 2);
    sfx.place();
  } else if (tool === 'anchor') {
    addAnchor(world, p.x, p.y);
    sfx.place();
  } else if (tool === 'grab') {
    grabbed = world.pointAt(p.x, p.y, 20);
  } else if (tool === 'erase') {
    const n = world.removeLinksNear(p.x, p.y, 26);
    if (n > 0) sfx.snap();
  }
  updateScore();
});

canvas.addEventListener('mousemove', (e) => {
  const p = toWorld(e);
  if (dragging) {
    dragging.cur = p;
  }
  if (grabbed) {
    grabbed.x = p.x;
    grabbed.y = p.y;
    grabbed.px = p.x;
    grabbed.py = p.y;
  }
});

window.addEventListener('mouseup', (e) => {
  if (dragging) {
    const p = toWorld(e);
    const len = Math.hypot(p.x - dragging.x, p.y - dragging.y);
    if (len > 12) {
      const l = tool === 'beam' ? addBeam(world, dragging.x, dragging.y, p.x, p.y) : addStrut(world, dragging.x, dragging.y, p.x, p.y);
      if (l) sfx.place();
    }
    dragging = null;
    updateScore();
  }
  grabbed = null;
});

window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  const t = TOOLS.find((x) => x.key === e.key);
  if (t) {
    tool = t.id;
    buildToolbar();
  }
  if (e.key === ' ') {
    e.preventDefault();
    dropLoad();
  }
  if (e.key.toLowerCase() === 'c') clearAll();
  if (e.key.toLowerCase() === 'm') {
    muted = !muted;
    sfx.setMuted(muted);
    buildToolbar();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

// ---- demo scenes (?demo=bridge|collapse|vehicle|build) ----

const demo = new URLSearchParams(location.search).get('demo') || '';
if (demo === 'bridge') {
  demoBridge(world);
  setMode('test');
} else if (demo === 'collapse') {
  const tower = demoCollapse(world);
  setMode('test');
  // Knock the tower's base out after a second and shove the tower
  // sideways, harder the higher up — so it topples instead of squashing.
  collapseKick = {
    at: 1.0,
    run() {
      for (const j of tower.base) {
        j.x += 20;
        j.px = j.x - 30;
      }
      world.links = world.links.filter((l) => !(tower.base.includes(l.a) && tower.base.includes(l.b)));
      for (const p of tower.tower) {
        const h = (GROUND_Y - p.y) / 300;
        p.px -= h * 22;
      }
    },
  };
} else if (demo === 'vehicle') {
  demoVehicle(world);
  setMode('drive');
  autoDrive = 1; // the car drives itself for the screenshot
} else if (demo === 'build') {
  demoBuild(world);
  setMode('build');
} else {
  // First visit: a small starter bridge so the sandbox is never empty.
  demoBuild(world);
}

// ---- loop ----

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = WORLD_W * dpr;
  canvas.height = WORLD_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Keep the 16:9 world undistorted inside the stage (letterbox it).
  const stage = document.getElementById('stage');
  const s = Math.min(stage.clientWidth / WORLD_W, stage.clientHeight / WORLD_H);
  canvas.style.width = `${Math.floor(WORLD_W * s)}px`;
  canvas.style.height = `${Math.floor(WORLD_H * s)}px`;
  canvas.style.left = `${Math.floor((stage.clientWidth - WORLD_W * s) / 2)}px`;
  canvas.style.top = `${Math.floor((stage.clientHeight - WORLD_H * s) / 2)}px`;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  acc += dt;
  const step = 1 / 60;
  while (acc >= step) {
    acc -= step;
    if (collapseKick && world.time >= collapseKick.at) {
      collapseKick.run();
      collapseKick = null;
    }
    const drive = autoDrive || (keys['arrowleft'] ? -1 : keys['arrowright'] ? 1 : 0);
    if (mode === 'drive' && drive !== 0) world.driveWheels(drive, 0.45);
    world.step(step);
    challenge.update();
  }
  drawWorld(ctx, world, { showStress, mode });
  // drag preview line
  if (dragging && dragging.cur) {
    ctx.strokeStyle = tool === 'beam' ? 'rgba(176,122,58,0.9)' : 'rgba(91,107,122,0.9)';
    ctx.lineWidth = tool === 'beam' ? 9 : 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(dragging.x, dragging.y);
    ctx.lineTo(dragging.cur.x, dragging.cur.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  updateScore();
  requestAnimationFrame(frame);
}

buildToolbar();
buildModes();
updateScore();
requestAnimationFrame(frame);

// Expose a little state for play-testing and screenshots.
window.__spanlab = { world, challenge, get mode() { return mode; } };
