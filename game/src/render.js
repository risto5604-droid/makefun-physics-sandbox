// SpanLab renderer: draws the world on a 2D canvas.
// Beams are drawn as thick planks coloured by live stress — green when calm,
// amber as they strain, red just before they snap — so the player can SEE
// which part of a bridge is about to fail. Water, cliffs and sky are flat
// painted shapes; every part is drawn from the physics state, nothing else.

import { WORLD_W, WORLD_H, GROUND_Y, GAP_LEFT, GAP_RIGHT, RIVER_Y, inWater } from './physics.js';

function stressColor(stress, showStress) {
  // stress is the link's mean constraint correction (px per solve).
  const a = Math.min(1, stress / 0.25);
  if (!showStress || a < 0.12) return null; // calm wood keeps its own colour
  if (a < 0.55) return `rgb(${Math.round(120 + a * 260)}, ${Math.round(200 - a * 120)}, 60)`;
  return `rgb(${Math.round(230 + a * 25)}, ${Math.round(160 - a * 140)}, 40)`;
}

export function drawWorld(ctx, world, opts) {
  const { showStress, mode } = opts;
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#8ec9ee');
  sky.addColorStop(0.7, '#cfe8f7');
  sky.addColorStop(1, '#e8f3da');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Sun + clouds
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[220, 90, 1], [700, 60, 0.7], [950, 150, 0.55]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * s, 0, Math.PI * 2);
    ctx.arc(cx + 30 * s, cy - 8 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(cx + 58 * s, cy, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant hills
  ctx.fillStyle = '#9dbb7e';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(200, 480, 420, GROUND_Y);
  ctx.quadraticCurveTo(700, 500, 900, GROUND_Y);
  ctx.quadraticCurveTo(1100, 510, WORLD_W, GROUND_Y);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.closePath();
  ctx.fill();

  // River in the gap
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(GAP_LEFT, RIVER_Y, GAP_RIGHT - GAP_LEFT, WORLD_H - RIVER_Y);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 3; i++) {
    const y = RIVER_Y + 12 + i * 10;
    ctx.fillRect(GAP_LEFT + 12 + ((world.time * 30 + i * 47) % 130), y, 34, 3);
  }

  // Ground: two cliffs with grass tops
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(0, GROUND_Y, GAP_LEFT, WORLD_H - GROUND_Y);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, WORLD_W - GAP_RIGHT, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#5d9b4a';
  ctx.fillRect(0, GROUND_Y, GAP_LEFT, 12);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, WORLD_W - GAP_RIGHT, 12);
  // Cliff faces
  ctx.fillStyle = '#6b4e2e';
  ctx.fillRect(GAP_LEFT - 6, GROUND_Y, 6, WORLD_H - GROUND_Y);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, 6, WORLD_H - GROUND_Y);

  // Gap labels
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RIVER GAP — span it!', (GAP_LEFT + GAP_RIGHT) / 2, GROUND_Y + 34);
  ctx.fillText('LEFT BANK', GAP_LEFT / 2, GROUND_Y + 44);
  ctx.fillText('RIGHT BANK', (GAP_RIGHT + WORLD_W) / 2, GROUND_Y + 44);

  // Links: beams, struts, spokes, rims
  for (const l of world.links) {
    const sc = stressColor(l.stress, showStress);
    if (l.kind === 'beam') {
      ctx.strokeStyle = sc ?? '#b07a3a';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
    } else if (l.kind === 'strut') {
      ctx.strokeStyle = sc ?? '#5b6b7a';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
    } else if (l.kind === 'rim') {
      ctx.strokeStyle = '#2c2c34';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
    } else {
      ctx.strokeStyle = '#8a8f98';
      ctx.lineWidth = 2;
    }
    ctx.beginPath();
    ctx.moveTo(l.a.x, l.a.y);
    ctx.lineTo(l.b.x, l.b.y);
    ctx.stroke();
    // Stress glow on overloaded beams
    if (sc && l.kind !== 'rim') {
      ctx.strokeStyle = sc;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Points
  for (const p of world.points) {
    if (p.kind === 'ball') {
      const grad = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.radius);
      grad.addColorStop(0, '#ff8a5c');
      grad.addColorStop(1, '#c33d12');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // weight label on heavy test loads
      if (p.mass >= 4) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(p.mass * 50)}kg`, p.x, p.y + 4);
      }
      continue;
    }
    if (p.kind === 'wheel-hub') {
      ctx.fillStyle = '#33333d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (p.kind === 'wheel-rim') {
      ctx.fillStyle = '#22222a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    // joints: small wooden pegs; fixed ones get a steel anchor ring
    ctx.fillStyle = p.fixed ? '#39424e' : '#7a4a1f';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.fixed ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    if (p.fixed) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Water splash hint where parts sink
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';

  // Mode banner inside the canvas (top-left, above the play area)
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(20,28,38,0.72)';
  const banner = mode === 'test' ? 'STRESS TEST — beams glow red before they snap' : mode === 'drive' ? 'DRIVE — hold ← → to spin the wheels' : 'BUILD — drag to place beams';
  const bw = ctx.measureText(banner).width + 28;
  ctx.fillRect(16, 14, bw, 30);
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'left';
  ctx.fillText(banner, 30, 34);
}
