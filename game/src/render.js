// Bellwardens of the Ninth Sky — all canvas art: terrain tiles, unit sprites,
// portraits and icons. No images, no fonts, no external assets; every shape is
// drawn from code so the game plays offline from static files.

import { CLASSES } from './data.js';

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, opts = {}) {
  ctx.save();
  if (opts.shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; }
  rr(ctx, x, y, w, h, opts.r ?? 14);
  ctx.fillStyle = opts.fill || 'rgba(16,20,36,0.92)';
  ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.stroke || 'rgba(255,217,138,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function bar(ctx, x, y, w, h, frac, color, bg) {
  ctx.save();
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg || '#141824';
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) {
    rr(ctx, x, y, fw, h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    rr(ctx, x + 1, y + 1, Math.max(0, fw - 2), h * 0.42, h / 3);
    ctx.fill();
  }
  ctx.restore();
}

// Word-wrap text; returns the height consumed.
export function wrap(ctx, text, x, y, maxW, lineH, maxLines = 99) {
  const words = String(text).split(/\s+/);
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return lines * lineH;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineH); lines++; }
  return lines * lineH;
}

const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

// --------------------------------------------------------------------- icons
export function drawIcon(ctx, icon, x, y, s, color = '#ffd98a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color; ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const u = s / 2;
  switch (icon) {
    case 'bell':
      ctx.beginPath();
      ctx.moveTo(-u * 0.62, u * 0.55);
      ctx.quadraticCurveTo(-u * 0.55, -u * 0.55, 0, -u * 0.72);
      ctx.quadraticCurveTo(u * 0.55, -u * 0.55, u * 0.62, u * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-u * 0.78, u * 0.55, u * 1.56, u * 0.2);
      ctx.beginPath(); ctx.arc(0, u * 0.92, u * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -u * 0.85, u * 0.16, 0, Math.PI * 2); ctx.fill();
      break;
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.9); ctx.lineTo(u * 0.75, -u * 0.6); ctx.lineTo(u * 0.75, u * 0.15);
      ctx.quadraticCurveTo(u * 0.75, u * 0.75, 0, u * 0.95);
      ctx.quadraticCurveTo(-u * 0.75, u * 0.75, -u * 0.75, u * 0.15);
      ctx.lineTo(-u * 0.75, -u * 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(0, -u * 0.05, u * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'bow':
      ctx.beginPath(); ctx.arc(-u * 0.25, 0, u * 0.92, -1.15, 1.15); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-u * 0.25 + Math.cos(-1.15) * u * 0.92, Math.sin(-1.15) * u * 0.92);
      ctx.lineTo(-u * 0.25 + Math.cos(1.15) * u * 0.92, Math.sin(1.15) * u * 0.92);
      ctx.lineWidth = Math.max(1.2, s * 0.045); ctx.stroke();
      ctx.lineWidth = Math.max(2, s * 0.08);
      ctx.beginPath(); ctx.moveTo(-u * 0.7, 0); ctx.lineTo(u * 0.85, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(u * 0.85, 0); ctx.lineTo(u * 0.55, -u * 0.22); ctx.lineTo(u * 0.55, u * 0.22); ctx.closePath(); ctx.fill();
      break;
    case 'flame':
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.95);
      ctx.quadraticCurveTo(u * 0.75, -u * 0.1, u * 0.55, u * 0.45);
      ctx.quadraticCurveTo(u * 0.4, u * 0.95, 0, u * 0.95);
      ctx.quadraticCurveTo(-u * 0.55, u * 0.9, -u * 0.6, u * 0.35);
      ctx.quadraticCurveTo(-u * 0.62, -u * 0.15, -u * 0.2, -u * 0.45);
      ctx.quadraticCurveTo(-u * 0.12, -u * 0.15, u * 0.12, -u * 0.28);
      ctx.quadraticCurveTo(u * 0.05, -u * 0.65, 0, -u * 0.95);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(0, u * 0.5, u * 0.24, u * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'cross':
      ctx.fillRect(-u * 0.22, -u * 0.9, u * 0.44, u * 1.8);
      ctx.fillRect(-u * 0.72, -u * 0.38, u * 1.44, u * 0.44);
      break;
    case 'star':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? u * 0.45 : u * 0.95;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      break;
    case 'wing':
      ctx.beginPath();
      ctx.moveTo(-u * 0.85, u * 0.7);
      ctx.quadraticCurveTo(-u * 0.2, -u * 0.85, u * 0.9, -u * 0.8);
      ctx.quadraticCurveTo(u * 0.35, -u * 0.25, u * 0.75, -u * 0.05);
      ctx.quadraticCurveTo(u * 0.2, u * 0.1, u * 0.5, u * 0.42);
      ctx.quadraticCurveTo(-u * 0.1, u * 0.55, -u * 0.85, u * 0.7);
      ctx.fill();
      break;
    case 'claw':
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * u * 0.5 - u * 0.16, -u * 0.8);
        ctx.quadraticCurveTo(i * u * 0.62, u * 0.1, i * u * 0.38, u * 0.9);
        ctx.quadraticCurveTo(i * u * 0.2, u * 0.05, i * u * 0.5 + u * 0.16, -u * 0.8);
        ctx.closePath(); ctx.fill();
      }
      break;
    case 'drop':
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.95);
      ctx.quadraticCurveTo(u * 0.7, u * 0.05, u * 0.62, u * 0.45);
      ctx.quadraticCurveTo(u * 0.5, u * 0.95, 0, u * 0.95);
      ctx.quadraticCurveTo(-u * 0.5, u * 0.95, -u * 0.62, u * 0.45);
      ctx.quadraticCurveTo(-u * 0.7, u * 0.05, 0, -u * 0.95);
      ctx.fill();
      break;
    case 'fist':
      rr(ctx, -u * 0.62, -u * 0.35, u * 1.24, u * 1.05, u * 0.3); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-u * 0.45 + i * u * 0.3, -u * 0.45, u * 0.17, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillRect(-u * 0.35, u * 0.62, u * 0.7, u * 0.35);
      break;
    case 'book':
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.55);
      ctx.quadraticCurveTo(-u * 0.55, -u * 0.85, -u * 0.85, -u * 0.7);
      ctx.lineTo(-u * 0.85, u * 0.75);
      ctx.quadraticCurveTo(-u * 0.5, u * 0.55, 0, u * 0.85);
      ctx.quadraticCurveTo(u * 0.5, u * 0.55, u * 0.85, u * 0.75);
      ctx.lineTo(u * 0.85, -u * 0.7);
      ctx.quadraticCurveTo(u * 0.55, -u * 0.85, 0, -u * 0.55);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.moveTo(0, -u * 0.55); ctx.lineTo(0, u * 0.85); ctx.stroke();
      break;
    case 'sword':
      ctx.save(); ctx.rotate(0.7);
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.98); ctx.lineTo(u * 0.18, -u * 0.55); ctx.lineTo(u * 0.13, u * 0.35);
      ctx.lineTo(-u * 0.13, u * 0.35); ctx.lineTo(-u * 0.18, -u * 0.55); ctx.closePath(); ctx.fill();
      ctx.fillRect(-u * 0.5, u * 0.35, u, u * 0.16);
      ctx.fillRect(-u * 0.09, u * 0.51, u * 0.18, u * 0.42);
      ctx.restore();
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, u * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------- terrain
const TILE_BASE = {
  '.': ['#43703f', '#4a7a45'], '=': ['#9a8a68', '#a39272'], 'F': ['#335c36', '#38633b'],
  'H': ['#76766c', '#7e7e74'], 'R': ['#6e6a5e', '#757165'], 'S': ['#8a7a52', '#937f56'],
  '#': ['#5e5a52', '#65615a'], '~': ['#7fa8d9', '#87b0de'],
};

export function drawTerrainTile(ctx, ch, x, y, s, tx, ty, time) {
  const [c1, c2] = TILE_BASE[ch] || TILE_BASE['.'];
  ctx.save();
  ctx.fillStyle = (tx + ty) % 2 ? c1 : c2;
  ctx.fillRect(x, y, s, s);
  // Bevel: light top-left, dark bottom-right.
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x, y, s, 3); ctx.fillRect(x, y, 3, s);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, y + s - 3, s, 3); ctx.fillRect(x + s - 3, y, 3, s);
  // Deterministic speckles.
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let i = 0; i < 5; i++) {
    const hx = hash2(tx * 7 + i, ty * 13), hy = hash2(tx * 11, ty * 5 + i);
    ctx.fillRect(x + 5 + hx * (s - 12), y + 5 + hy * (s - 12), 3, 2);
  }
  const cx = x + s / 2, cy = y + s / 2;
  if (ch === '~') {
    const g = ctx.createLinearGradient(x, y, x, y + s);
    g.addColorStop(0, '#9dc2ea'); g.addColorStop(1, '#5f8fc9');
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 3; i++) {
      const ox = ((hash2(tx, ty + i) * s + time * (6 + i * 3)) % (s + 30)) - 15;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + 14 + i * 19, 17, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(x + ox + 12, y + 11 + i * 19, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === 'F') {
    for (const [ox, oy, sc] of [[-15, 8, 0.9], [13, 4, 1.05], [0, -12, 1.15]]) {
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(cx + ox - 2.5, cy + oy + 8 * sc, 5, 9);
      for (let layer = 0; layer < 3; layer++) {
        const w = (21 - layer * 5) * sc, top = cy + oy - 20 * sc + layer * 10 * sc;
        ctx.fillStyle = ['#2c5230', '#35653a', '#3f7a46'][layer];
        ctx.beginPath();
        ctx.moveTo(cx + ox, top); ctx.lineTo(cx + ox + w / 2, top + 17 * sc); ctx.lineTo(cx + ox - w / 2, top + 17 * sc);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy - 21 * sc, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = '#8d8d84';
    ctx.beginPath();
    ctx.moveTo(x + 5, y + s - 8); ctx.lineTo(cx - 6, y + 12); ctx.lineTo(cx + 14, y + 20); ctx.lineTo(x + s - 5, y + s - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8a89e';
    ctx.beginPath();
    ctx.moveTo(cx - 6, y + 12); ctx.lineTo(cx + 14, y + 20); ctx.lineTo(cx + 2, y + 34); ctx.lineTo(cx - 12, y + 28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2f0e6';
    ctx.beginPath();
    ctx.moveTo(cx - 6, y + 12); ctx.lineTo(cx + 3, y + 15); ctx.lineTo(cx - 2, y + 23); ctx.lineTo(cx - 10, y + 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,0.9)';
    ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'right';
    ctx.fillText('▲', x + s - 6, y + 16);
  } else if (ch === '=') {
    ctx.strokeStyle = 'rgba(70,60,45,0.5)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      rr(ctx, x + 7 + (i % 2) * 26, y + 7 + i * 19, 24, 15, 5); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,200,0.35)';
    ctx.fillRect(cx - 1.5, y + 4, 3, s - 8);
  } else if (ch === 'R') {
    ctx.fillStyle = '#8d887a';
    ctx.fillRect(x + 10, y + 16, 10, 34); ctx.fillRect(x + s - 20, y + 24, 10, 26);
    ctx.fillStyle = '#a39d8d';
    ctx.fillRect(x + 7, y + 11, 16, 7); ctx.fillRect(x + s - 23, y + 19, 16, 7);
    ctx.fillRect(x + 7, y + 48, 16, 6); ctx.fillRect(x + s - 23, y + 48, 16, 6);
    ctx.strokeStyle = 'rgba(40,36,28,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 15, y + 18); ctx.lineTo(x + 12, y + 34); ctx.lineTo(x + 17, y + 46); ctx.stroke();
    ctx.fillStyle = 'rgba(255,217,138,0.75)';
    ctx.beginPath(); ctx.arc(cx, cy + 12, 3, 0, Math.PI * 2); ctx.fill();
  } else if (ch === 'S') {
    ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 25, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,138,0.4)';
    ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#6e5c38';
    ctx.fillRect(cx - 16, cy + 16, 32, 8);
  } else if (ch === '#') {
    ctx.fillStyle = '#7d786c';
    ctx.fillRect(cx - 13, y + 8, 26, s - 14);
    ctx.fillStyle = '#948f80';
    ctx.fillRect(cx - 17, y + 4, 34, 9);
    ctx.fillRect(cx - 17, y + s - 13, 34, 9);
    ctx.strokeStyle = 'rgba(35,32,26,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 4, y + 14); ctx.lineTo(cx + 3, y + 32); ctx.lineTo(cx - 5, y + 50); ctx.stroke();
    ctx.fillStyle = 'rgba(255,122,69,0.5)';
    ctx.beginPath(); ctx.arc(cx + 7, y + 22, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - 8, y + 42, 3, 0, Math.PI * 2); ctx.fill();
  } else {
    // Meadow flowers / grass tufts.
    for (let i = 0; i < 4; i++) {
      const fx = x + 8 + hash2(tx * 3 + i, ty * 7) * (s - 16);
      const fy = y + 10 + hash2(tx * 9, ty * 3 + i) * (s - 20);
      ctx.strokeStyle = 'rgba(30,70,34,0.8)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 5); ctx.lineTo(fx - 3, fy - 3);
      ctx.moveTo(fx, fy + 5); ctx.lineTo(fx + 3, fy - 4);
      ctx.stroke();
      if (hash2(tx + i, ty) > 0.55) {
        ctx.fillStyle = ['#ffd98a', '#ff9ab8', '#ffffff'][i % 3];
        ctx.beginPath(); ctx.arc(fx, fy - 5, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ portraits
export function drawPortrait(ctx, unit, x, y, r) {
  const c = CLASSES[unit.cls] || CLASSES.warden;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  const g = ctx.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, c.color); g.addColorStop(1, '#141824');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Shoulders / robe.
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.ellipse(x, y + r * 1.05, r * 0.82, r * 0.72, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.28, y + r * 0.52); ctx.lineTo(x, y + r * 0.95); ctx.lineTo(x + r * 0.28, y + r * 0.52);
  ctx.lineTo(x + r * 0.16, y + r * 0.48); ctx.lineTo(x, y + r * 0.78); ctx.lineTo(x - r * 0.16, y + r * 0.48);
  ctx.closePath(); ctx.fill();
  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.08, r * 0.42, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  drawHeadgear(ctx, unit.cls, c, x, y - r * 0.08, r * 0.46);
  // Eyes.
  const eyeY = y - r * 0.1, eyeDX = r * 0.17;
  if (c.side === 'enemy') {
    ctx.fillStyle = c.accent;
    ctx.shadowColor = c.accent; ctx.shadowBlur = r * 0.22;
    ctx.beginPath(); ctx.arc(x - eyeDX, eyeY, r * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + eyeDX, eyeY, r * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(20,10,8,0.85)'; ctx.lineWidth = Math.max(1.4, r * 0.05);
    ctx.beginPath(); ctx.moveTo(x - r * 0.16, y + r * 0.24); ctx.lineTo(x + r * 0.16, y + r * 0.24); ctx.stroke();
  } else {
    ctx.fillStyle = '#241c14';
    ctx.beginPath(); ctx.arc(x - eyeDX, eyeY, r * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + eyeDX, eyeY, r * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,30,0.8)'; ctx.lineWidth = Math.max(1.2, r * 0.045);
    ctx.beginPath(); ctx.arc(x, y + r * 0.14, r * 0.16, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = 'rgba(255,150,130,0.45)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y + r * 0.1, r * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.1, r * 0.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = c.side === 'hero' ? '#ffd98a' : '#ff8a6a';
  ctx.lineWidth = Math.max(1.6, r * 0.07);
  ctx.stroke();
  ctx.restore();
}

function drawHeadgear(ctx, clsId, c, x, y, r) {
  ctx.save();
  if (clsId === 'warden') {
    ctx.fillStyle = '#9ab6cc';
    ctx.beginPath(); ctx.arc(x, y - r * 0.12, r * 1.02, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    ctx.fillRect(x - r * 1.02, y - r * 0.18, r * 2.04, r * 0.22);
    ctx.fillStyle = '#c6532e';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.14, y - r * 1.05);
    ctx.quadraticCurveTo(x + r * 0.5, y - r * 1.5, x + r * 0.95, y - r * 0.95);
    ctx.quadraticCurveTo(x + r * 0.35, y - r * 0.95, x + r * 0.14, y - r * 0.8);
    ctx.closePath(); ctx.fill();
  } else if (clsId === 'archer' || clsId === 'wraith') {
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.05, y + r * 0.75);
    ctx.quadraticCurveTo(x - r * 1.1, y - r * 1.15, x, y - r * 1.25);
    ctx.quadraticCurveTo(x + r * 1.1, y - r * 1.15, x + r * 1.05, y + r * 0.75);
    ctx.quadraticCurveTo(x + r * 0.55, y + r * 0.25, x + r * 0.6, y - r * 0.55);
    ctx.quadraticCurveTo(x, y - r * 0.95, x - r * 0.6, y - r * 0.55);
    ctx.quadraticCurveTo(x - r * 0.55, y + r * 0.25, x - r * 1.05, y + r * 0.75);
    ctx.fill();
  } else if (clsId === 'pyre') {
    ctx.fillStyle = '#8a3a1e';
    ctx.beginPath();
    ctx.moveTo(x - r * 1.15, y - r * 0.35); ctx.lineTo(x + r * 0.25, y - r * 1.85); ctx.lineTo(x + r * 1.0, y - r * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c6532e';
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.32, r * 1.18, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    drawIcon(ctx, 'flame', x + r * 0.28, y - r * 1.8, r * 0.62, '#ff9a5c');
  } else if (clsId === 'mender') {
    ctx.fillStyle = c.hair;
    ctx.beginPath(); ctx.arc(x, y - r * 0.32, r * 0.98, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.72, y - r * 0.95, r * 0.38, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - r * 1.0, y - r * 0.35, r * 0.3, r * 1.15);
    ctx.fillRect(x + r * 0.7, y - r * 0.35, r * 0.3, r * 1.15);
    drawIcon(ctx, 'bell', x, y - r * 0.92, r * 0.55, '#ffd98a');
  } else if (clsId === 'cantor') {
    ctx.fillStyle = '#6e4a3a';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.85, y - r * 0.25);
    ctx.quadraticCurveTo(x - r * 0.8, y - r * 1.5, x, y - r * 1.65);
    ctx.quadraticCurveTo(x + r * 0.8, y - r * 1.5, x + r * 0.85, y - r * 0.25);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a2e3e'; ctx.fillRect(x - r * 1.0, y - r * 0.32, r * 2.0, r * 0.24);
    ctx.strokeStyle = '#1c1016'; ctx.lineWidth = Math.max(1.4, r * 0.07);
    ctx.beginPath(); ctx.moveTo(x + r * 0.15, y - r * 1.55); ctx.lineTo(x - r * 0.1, y - r * 0.8); ctx.lineTo(x + r * 0.3, y - r * 0.35); ctx.stroke();
  } else {
    // Rust helmets with horns.
    ctx.fillStyle = '#7a4a34';
    ctx.beginPath(); ctx.arc(x, y - r * 0.15, r * 1.02, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - r * 1.02, y - r * 0.2, r * 2.04, r * 0.2);
    ctx.strokeStyle = '#c9b896'; ctx.lineWidth = Math.max(2, r * 0.16); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 0.9, y - r * 0.55); ctx.quadraticCurveTo(x - r * 1.45, y - r * 0.85, x - r * 1.35, y - r * 1.35); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + r * 0.9, y - r * 0.55); ctx.quadraticCurveTo(x + r * 1.45, y - r * 0.85, x + r * 1.35, y - r * 1.35); ctx.stroke();
    ctx.fillStyle = 'rgba(255,122,69,0.65)';
    ctx.beginPath(); ctx.arc(x - r * 0.45, y - r * 0.62, r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * 0.55, y - r * 0.45, r * 0.12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// -------------------------------------------------------------------- sprites
export function drawUnit(ctx, unit, cx, cy, tile, time, opts = {}) {
  const c = CLASSES[unit.cls];
  const big = unit.cls === 'brute' || unit.cls === 'cantor';
  const s = (big ? 1.22 : 1) * tile / 66;
  const bob = Math.sin(time * 3 + unit.x * 1.7 + unit.y) * 1.6;
  const flip = c.side === 'enemy' ? -1 : 1;
  ctx.save();
  // Shadow.
  ctx.fillStyle = 'rgba(8,10,18,0.42)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 23 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(cx, cy + bob);
  ctx.scale(flip * s, s);
  if (unit.cls === 'wraith') ctx.globalAlpha = 0.88;
  const outline = 'rgba(16,12,10,0.55)';
  ctx.lineWidth = 1.6; ctx.strokeStyle = outline;

  // Robe / legs.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  if (unit.cls === 'pyre' || unit.cls === 'mender' || unit.cls === 'wraith' || unit.cls === 'cantor') {
    ctx.moveTo(-13, 22);
    if (unit.cls === 'wraith') {
      for (let i = 0; i <= 4; i++) ctx.lineTo(-13 + i * 6.5, 22 - (i % 2) * 6);
    } else ctx.lineTo(13, 22);
    ctx.lineTo(8, -8); ctx.lineTo(-8, -8); ctx.closePath();
  } else {
    ctx.moveTo(-11, 22); ctx.lineTo(-4, 22); ctx.lineTo(-3, 4); ctx.lineTo(3, 4); ctx.lineTo(5, 22); ctx.lineTo(12, 22);
    ctx.lineTo(10, -8); ctx.lineTo(-10, -8); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  // Belt / trim.
  ctx.fillStyle = c.accent;
  ctx.fillRect(-9, 2, 18, 4);
  // Torso shading.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-9, -8, 6, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.fillRect(4, -8, 6, 14);

  // Class gear (drawn before the head so hoods/hats overlap naturally).
  if (unit.cls === 'warden') {
    ctx.fillStyle = '#7fa8c9';
    rr(ctx, 6, -12, 17, 30, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3f7fbf'; rr(ctx, 9, -9, 11, 24, 4); ctx.fill();
    drawIcon(ctx, 'bell', 14.5, 2, 15, '#ffd98a');
    ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(-20, -13); ctx.stroke();
    ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(-12, 0); ctx.stroke();
  } else if (unit.cls === 'archer') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(10, -2, 17, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(10 + Math.cos(-1.2) * 17, -2 + Math.sin(-1.2) * 17);
    ctx.lineTo(10 + Math.cos(1.2) * 17, -2 + Math.sin(1.2) * 17);
    ctx.stroke();
    ctx.strokeStyle = '#e8dcc2'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
    ctx.fillStyle = '#8a5a2e'; rr(ctx, -15, -10, 7, 16, 3); ctx.fill();
    ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-14, -17); ctx.moveTo(-10, -10); ctx.lineTo(-10, -18); ctx.stroke();
  } else if (unit.cls === 'pyre' || unit.cls === 'mender' || unit.cls === 'cantor') {
    ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(16, -20); ctx.stroke();
    if (unit.cls === 'pyre') {
      ctx.save(); ctx.shadowColor = '#ff9a5c'; ctx.shadowBlur = 13;
      drawIcon(ctx, 'flame', 16, -26, 19, '#ff9a5c');
      ctx.restore();
    } else {
      drawIcon(ctx, 'bell', 16, -25, 17, unit.cls === 'cantor' ? '#ff8aa5' : '#ffd98a');
    }
  } else if (unit.cls === 'husk' || unit.cls === 'wraith') {
    ctx.strokeStyle = c.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(17, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-15, 8); ctx.stroke();
    ctx.strokeStyle = '#d8cbb2'; ctx.lineWidth = 2;
    for (const [hx, hy] of [[17, 6], [-15, 8]]) {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 5 + Math.abs(i), hy + 4 + i * 3.4); ctx.stroke();
      }
    }
    if (unit.cls === 'wraith') {
      ctx.strokeStyle = '#cfd8ff'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(17, 6); ctx.lineTo(25, -2); ctx.stroke();
    }
  } else if (unit.cls === 'spitter') {
    ctx.fillStyle = '#86a84e';
    ctx.beginPath(); ctx.ellipse(4, 6, 13, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(182,227,106,0.85)';
    for (const [ox, oy, r] of [[-2, 0, 3.4], [8, 10, 2.8], [12, 1, 2.2]]) {
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = '#8a4a38';
    ctx.beginPath(); ctx.arc(16, 8, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-16, 10, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,122,69,0.6)';
    ctx.beginPath(); ctx.arc(13, 4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-6, -2, 3.6, 0, Math.PI * 2); ctx.fill();
  }

  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.ellipse(0, -17, 9.5, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  drawHeadgear(ctx, unit.cls, c, 0, -17, 10.5);
  // Eyes (facing the foe).
  if (c.side === 'enemy') {
    ctx.fillStyle = c.accent;
    ctx.shadowColor = c.accent; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(3.6, -17, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-3.4, -17, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = '#241c14';
    ctx.beginPath(); ctx.arc(3.6, -17, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-3.4, -17, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (opts.dim) {
    ctx.fillStyle = 'rgba(20,24,38,0.45)';
    ctx.fillRect(-24, -42, 48, 68);
  }
  ctx.restore();
}
