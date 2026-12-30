import { CARGO, COLORS, VIEW_H, VIEW_W } from './constants';
import type { Game } from './game';
import type { Player } from './player';
import type { LevelTheme, Sign, Slope, Solid } from './types';

type SunPalette = NonNullable<LevelTheme['sun']>;

const TAU = Math.PI * 2;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function mod(v: number, m: number): number {
  return ((v % m) + m) % m;
}

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function topRR(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points = 5): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / points) * i - Math.PI / 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ───────────────────────── Фоновые декорации (детерминированные) ─────────────────────────

const CLOUDS = [
  { x: 130, y: 108, s: 1.05, drift: 5, f: 0.12 },
  { x: 590, y: 68, s: 0.72, drift: -3, f: 0.1 },
  { x: 930, y: 152, s: 0.9, drift: 4, f: 0.16 },
  { x: 1340, y: 92, s: 0.66, drift: -2, f: 0.11 },
  { x: 1700, y: 134, s: 1.0, drift: 3, f: 0.14 },
];

type BgPropKind = 'lollipop' | 'cupcake' | 'donut' | 'bush' | 'house';

const BG_PROPS: Array<{ x: number; kind: BgPropKind; s: number; color: string }> = [
  { x: 40, kind: 'lollipop', s: 0.95, color: '#ff7fa0' },
  { x: 580, kind: 'bush', s: 1.0, color: '#6fce83' },
  { x: 1030, kind: 'cupcake', s: 0.9, color: '#ffd35a' },
  { x: 1510, kind: 'donut', s: 0.95, color: '#ff9ab4' },
  { x: 1980, kind: 'lollipop', s: 1.05, color: '#7fd7f0' },
  { x: 2490, kind: 'house', s: 0.92, color: '#d89a5c' },
  { x: 2970, kind: 'bush', s: 0.9, color: '#82d48f' },
  { x: 3420, kind: 'cupcake', s: 1.05, color: '#b696ff' },
  { x: 3940, kind: 'lollipop', s: 0.9, color: '#ffb25c' },
  { x: 4380, kind: 'donut', s: 1.0, color: '#99e0ff' },
  { x: 4880, kind: 'house', s: 0.82, color: '#ce8b6a' },
  { x: 5390, kind: 'bush', s: 1.05, color: '#74cc86' },
  { x: 5860, kind: 'cupcake', s: 0.96, color: '#ff99b5' },
  { x: 6340, kind: 'lollipop', s: 1.0, color: '#a2dc6f' },
  { x: 6840, kind: 'donut', s: 0.86, color: '#ffc76e' },
  { x: 7300, kind: 'house', s: 0.88, color: '#d99a62' },
];

export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D недоступен в этом браузере');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(VIEW_W * this.dpr);
    this.canvas.height = Math.round(VIEW_H * this.dpr);
  }

  render(game: Game): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    this.drawBackground(ctx, game.cameraX, game.worldTime, game.level.theme);

    const shakeAmount = game.cameraShake;
    const shakeX = shakeAmount > 0 ? (hash(game.worldTime * 991.3) - 0.5) * 17 * shakeAmount : 0;
    const shakeY = shakeAmount > 0 ? (hash(game.worldTime * 613.7 + 4.2) - 0.5) * 12 * shakeAmount : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    ctx.save();
    ctx.translate(-game.cameraX, 0);

    this.drawPits(ctx, game);
    for (let i = 0; i < game.level.solids.length; i++) {
      const solid = game.level.solids[i]!;
      if (!solid.blink) {
        this.drawSolid(ctx, solid);
        continue;
      }
      const on = game.blinkOn[i] !== false;
      if (on) {
        // Перед исчезновением блок чуть-чуть дрожит.
        this.drawSolid(ctx, solid);
        if (solid.blink) {
          const cycle = solid.blink.on + solid.blink.off;
          const t = (((game.moverTime + (solid.blink.phase ?? 0)) % cycle) + cycle) % cycle;
          if (t > solid.blink.on - 0.45) {
            ctx.save();
            ctx.globalAlpha = 0.35 + 0.35 * Math.sin(game.worldTime * 34);
            ctx.strokeStyle = '#fff7e4';
            ctx.lineWidth = 3;
            rr(ctx, solid.x - 2, solid.y - 2, solid.w + 4, solid.h + 8, 7);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else {
        this.drawBlinkGhost(ctx, solid);
      }
    }
    this.drawMovers(ctx, game);
    for (const slope of game.level.slopes) this.drawSlope(ctx, slope);
    this.drawCheckpointFlags(ctx, game);
    this.drawSigns(ctx, game);
    this.drawGate(ctx, game);
    this.drawPlates(ctx, game);
    if (game.level.hook) this.drawHookGantry(ctx, game);
    this.drawFinish(ctx, game);
    this.drawGarlands(ctx, game);
    this.drawSecrets(ctx, game);

    this.drawShadows(ctx, game);
    this.drawRopes(ctx, game);
    this.drawCargo(ctx, game);
    for (const player of game.players) this.drawPlayer(ctx, game, player);
    game.particles.draw(ctx);
    game.particles.drawTexts(ctx);
    for (const player of game.players) this.drawHints(ctx, game, player);
    for (const player of game.players) this.drawBubble(ctx, game, player);

    ctx.restore();
    ctx.restore();

    this.drawScreenEffects(ctx, game);
  }

  // ───────────────────────── Фон ─────────────────────────

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    camX: number,
    t: number,
    theme?: LevelTheme,
  ): void {
    const skyColors = theme?.sky ?? ['#57c8ee', '#9fe4ef', '#ffe8b8', '#ffd8a1'];
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, skyColors[0]);
    sky.addColorStop(0.48, skyColors[1]);
    sky.addColorStop(0.78, skyColors[2]);
    sky.addColorStop(1, skyColors[3]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (theme?.stars) this.drawStars(ctx, camX, t);

    this.drawSun(ctx, 1102 - camX * 0.025, 118, t, theme?.sun);
    for (const c of CLOUDS) {
      const x = mod(c.x - camX * c.f + t * c.drift, VIEW_W + 360) - 180;
      this.drawCloud(ctx, x, c.y, c.s, theme?.cloudFill, theme?.cloudShade);
    }

    // Дальние сахарные холмы.
    const farCap = theme?.stars
      ? 'rgba(226, 232, 255, 0.22)'
      : theme
        ? 'rgba(255, 244, 230, 0.45)'
        : undefined;
    this.drawHills(ctx, camX, 0.1, 640, 705, 190, theme?.hillsFar ?? '#8edcc2', farCap);
    this.drawHills(ctx, camX, 0.19, 560, 742, 150, theme?.hillsNear ?? '#5fc4a4');

    // Средний план: леденцы, кексы, пончики и пряничные домики.
    const baseline = 655;
    for (const prop of BG_PROPS) {
      const x = prop.x - camX * 0.5 + 170;
      if (x < -180 || x > VIEW_W + 180) continue;
      this.drawBgProp(ctx, prop.kind, x, baseline + hash(prop.x) * 14, prop.s, prop.color);
    }

    // Мягкая дымка у линии земли.
    const haze = ctx.createLinearGradient(0, 560, 0, VIEW_H);
    haze.addColorStop(0, theme?.hazeTop ?? 'rgba(255, 238, 197, 0)');
    haze.addColorStop(1, theme?.hazeBottom ?? 'rgba(255, 226, 180, 0.4)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 560, VIEW_W, VIEW_H - 560);
  }

  private drawStars(ctx: CanvasRenderingContext2D, camX: number, t: number): void {
    ctx.save();
    for (let i = 0; i < 76; i++) {
      const layer = i % 3;
      const x = mod(hash(i * 7.3 + 1.7) * (VIEW_W + 240) - camX * (0.015 + layer * 0.012), VIEW_W + 240) - 120;
      const y = 14 + hash(i * 3.1 + 2.4) * (300 - layer * 24);
      const twinkle = 0.55 + 0.45 * Math.sin(t * (1.2 + layer * 0.5) + i * 1.7);
      ctx.globalAlpha = (0.38 + layer * 0.2) * twinkle;
      ctx.fillStyle = i % 9 === 0 ? '#ffe9b8' : '#e8edff';
      if (i % 11 === 0) {
        starPath(ctx, x, y, 4.6, 1.9);
        ctx.fill();
      } else {
        circle(ctx, x, y, 0.9 + (i % 4) * 0.35);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawSun(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    t: number,
    palette?: SunPalette,
  ): void {
    const glowColor = palette?.glow ?? 'rgba(255, 237, 153, 0.6)';
    const rayColor = palette?.ray ?? '#ffd45e';
    const bodyColor = palette?.body ?? '#ffe478';
    const strokeColor = palette?.stroke ?? '#e8a93f';
    const faceColor = palette?.face ?? '#7a4a2a';
    const blushColor = palette?.blush ?? 'rgba(255, 130, 130, 0.35)';

    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 30, 0, 0, 150);
    glow.addColorStop(0, glowColor);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    circle(ctx, 0, 0, 150);
    ctx.fill();

    ctx.save();
    ctx.rotate(t * 0.07);
    ctx.strokeStyle = rayColor;
    ctx.lineWidth = 7;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 66, Math.sin(a) * 66);
      ctx.lineTo(Math.cos(a) * (i % 2 === 0 ? 90 : 80), Math.sin(a) * (i % 2 === 0 ? 90 : 80));
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4;
    circle(ctx, 0, 0, 52);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ellipse(ctx, -18, -22, 16, 9);
    ctx.fill();

    ctx.strokeStyle = faceColor;
    ctx.fillStyle = faceColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-17, -5, 6, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(17, -5, 6, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 6, 15, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = blushColor;
    ellipse(ctx, -31, 8, 8, 5);
    ctx.fill();
    ellipse(ctx, 31, 8, 8, 5);
    ctx.fill();
    ctx.restore();
  }

  private drawCloud(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    fill = 'rgba(255, 255, 255, 0.86)',
    shade = 'rgba(255, 197, 176, 0.28)',
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = fill;
    circle(ctx, -52, 8, 28);
    ctx.fill();
    circle(ctx, -18, -8, 36);
    ctx.fill();
    circle(ctx, 26, -2, 31);
    ctx.fill();
    circle(ctx, 58, 12, 24);
    ctx.fill();
    rr(ctx, -62, 6, 138, 30, 15);
    ctx.fill();
    ctx.fillStyle = shade;
    rr(ctx, -50, 26, 118, 9, 5);
    ctx.fill();
    ctx.restore();
  }

  private drawHills(
    ctx: CanvasRenderingContext2D,
    camX: number,
    factor: number,
    period: number,
    baseY: number,
    amp: number,
    color: string,
    capColor: string | false | undefined = undefined,
  ): void {
    const offset = mod(camX * factor, period);
    ctx.fillStyle = color;
    for (let i = -1; i < Math.ceil(VIEW_W / period) + 2; i++) {
      const cx = i * period - offset + period * 0.3;
      ellipse(ctx, cx, baseY, period * 0.54, amp);
      ctx.fill();
    }
    // Кремовые «шапки» на дальних холмах (у уровня без темы — как раньше).
    const caps = capColor === undefined && factor < 0.15 ? 'rgba(255, 250, 233, 0.55)' : capColor;
    if (caps) {
      ctx.fillStyle = caps;
      for (let i = -1; i < Math.ceil(VIEW_W / period) + 2; i++) {
        const cx = i * period - offset + period * 0.3;
        ellipse(ctx, cx, baseY - amp + 22, period * 0.16, 16);
        ctx.fill();
      }
    }
  }

  private drawBgProp(
    ctx: CanvasRenderingContext2D,
    kind: BgPropKind,
    x: number,
    baseY: number,
    s: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(s, s);
    ctx.globalAlpha = 0.93;
    const ink = 'rgba(52, 32, 63, 0.6)';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;

    if (kind === 'lollipop') {
      ctx.strokeStyle = '#e6c59c';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -106);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.fillStyle = color;
      circle(ctx, 0, -134, 34);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fff7e4';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const a = (i / 30) * Math.PI * 4.2;
        const r = 4 + (i / 30) * 23;
        const px = Math.cos(a) * r;
        const py = -134 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ellipse(ctx, -13, -150, 8, 5);
      ctx.fill();
    } else if (kind === 'cupcake') {
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath();
      ctx.moveTo(-36, -44);
      ctx.lineTo(36, -44);
      ctx.lineTo(26, 6);
      ctx.lineTo(-26, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(52,32,63,.25)';
      ctx.lineWidth = 3;
      for (let i = -20; i <= 20; i += 13) {
        ctx.beginPath();
        ctx.moveTo(i, -40);
        ctx.lineTo(i * 0.72, 2);
        ctx.stroke();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.fillStyle = color;
      circle(ctx, -24, -52, 20);
      ctx.fill();
      ctx.stroke();
      circle(ctx, 0, -66, 25);
      ctx.fill();
      ctx.stroke();
      circle(ctx, 25, -51, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ellipse(ctx, -8, -74, 9, 6);
      ctx.fill();
      ctx.fillStyle = '#ff5d6f';
      circle(ctx, 2, -95, 9);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'donut') {
      ctx.fillStyle = '#eeb36a';
      circle(ctx, 0, -58, 46);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, -58, 44, Math.PI * 0.06, Math.PI * 0.94 + Math.PI, false);
      // Простая глазурь: верхняя «шапка» с волнистым краем.
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe8c2';
      circle(ctx, 0, -58, 15);
      ctx.fill();
      ctx.stroke();
      const sprinkles = ['#fff7e4', '#ffd35a', '#7fe3ff', '#8dd35a'];
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI * 0.15 - i * 0.42;
        const sx = Math.cos(a) * 28;
        const sy = -58 + Math.sin(a) * 28;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + 1.3);
        ctx.fillStyle = sprinkles[i % sprinkles.length]!;
        rr(ctx, -5, -2, 10, 4, 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'bush') {
      ctx.fillStyle = color;
      for (let i = 0; i < 3; i++) {
        const bx = (i - 1) * 38;
        const r = i === 1 ? 46 : 33;
        circle(ctx, bx, -r + 10, r);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 247, 228, 0.7)';
      ellipse(ctx, -38, -52, 14, 8);
      ctx.fill();
      ellipse(ctx, 4, -74, 18, 9);
      ctx.fill();
      ellipse(ctx, 42, -50, 12, 7);
      ctx.fill();
    } else {
      // Пряничный домик.
      ctx.fillStyle = color;
      rr(ctx, -58, -100, 116, 108, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3df';
      ctx.beginPath();
      ctx.moveTo(-74, -96);
      ctx.lineTo(0, -156);
      ctx.lineTo(74, -96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ff9fb4';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-62, -102);
      ctx.quadraticCurveTo(-40, -84, -24, -100);
      ctx.quadraticCurveTo(0, -84, 22, -100);
      ctx.quadraticCurveTo(40, -84, 62, -100);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.fillStyle = '#7c4339';
      rr(ctx, 8, -58, 34, 66, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe89a';
      circle(ctx, -28, -58, 17);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-28, -75);
      ctx.lineTo(-28, -41);
      ctx.moveTo(-45, -58);
      ctx.lineTo(-11, -58);
      ctx.stroke();
      ctx.fillStyle = '#ffe89a';
      circle(ctx, 25, -36, 3.5);
      ctx.fill();
    }
    ctx.restore();
  }

  // ───────────────────────── Мир: ямы, платформы, доски ─────────────────────────

  private drawPits(ctx: CanvasRenderingContext2D, game: Game): void {
    const t = game.worldTime;
    for (const pit of game.level.pits) {
      const { x1, x2, y } = pit;
      const w = x2 - x1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1, y - 22, w, VIEW_H - y + 60);
      ctx.clip();

      const jam = ctx.createLinearGradient(0, y - 10, 0, VIEW_H);
      jam.addColorStop(0, '#ff6d96');
      jam.addColorStop(0.4, '#e94376');
      jam.addColorStop(1, '#a51f58');
      ctx.fillStyle = jam;
      ctx.fillRect(x1, y - 20, w, VIEW_H - y + 80);

      // Волнистая поверхность.
      ctx.beginPath();
      ctx.moveTo(x1 - 4, y + 8);
      for (let x = x1 - 4; x <= x2 + 10; x += 14) {
        const wave = Math.sin(x * 0.038 + t * 2.2) * 4 + Math.sin(x * 0.071 - t * 1.35) * 2.2;
        ctx.lineTo(x, y + wave);
      }
      ctx.lineTo(x2 + 10, y - 24);
      ctx.lineTo(x1 - 4, y - 24);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 188, 210, 0.62)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x1, y + 16);
      for (let x = x1; x <= x2; x += 16) {
        ctx.lineTo(x, y + 16 + Math.sin(x * 0.05 - t * 1.8) * 3);
      }
      ctx.strokeStyle = 'rgba(255, 225, 235, 0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Пузырьки и ягодки.
      for (let k = 0; k < 7; k++) {
        const bx = x1 + 24 + hash(k * 3.1 + pit.y) * (w - 48);
        const rise = mod(t * (16 + k * 3) + k * 37, 90);
        const by = y + 70 - rise;
        ctx.globalAlpha = 0.55 * (1 - rise / 100);
        ctx.strokeStyle = '#ffd7e4';
        ctx.lineWidth = 2.5;
        circle(ctx, bx, by, 3 + (k % 3) * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (let k = 0; k < 4; k++) {
        const bx = x1 + 34 + hash(k * 7.3 + x1) * (w - 68);
        const by = y + 34 + hash(k * 2.7 + x2) * 30;
        ctx.fillStyle = k % 2 === 0 ? '#ff3f63' : '#ff7a52';
        circle(ctx, bx, by, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.4)';
        circle(ctx, bx - 2, by - 2, 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawSolid(ctx: CanvasRenderingContext2D, s: Solid): void {
    if (s.kind === 'plank') {
      this.drawPlank(ctx, s);
      return;
    }
    if (s.kind === 'stone') {
      this.drawStone(ctx, s);
      return;
    }

    const isStep = s.kind === 'step';
    const bottom = Math.min(s.y + s.h, VIEW_H + 40);
    const height = Math.max(24, bottom - s.y);
    const radius = isStep ? 13 : 16;

    // Тело платформы.
    const body = ctx.createLinearGradient(0, s.y, 0, Math.min(s.y + 250, bottom));
    if (isStep) {
      body.addColorStop(0, '#f0bf75');
      body.addColorStop(0.55, '#db9c55');
      body.addColorStop(1, '#b8743f');
    } else {
      body.addColorStop(0, '#ae664c');
      body.addColorStop(0.55, '#8e5048');
      body.addColorStop(1, '#683946');
    }
    ctx.fillStyle = body;
    topRR(ctx, s.x, s.y, s.w, height, radius);
    ctx.fill();

    // Узор внутри (точки-посыпка).
    ctx.save();
    topRR(ctx, s.x, s.y, s.w, height, radius);
    ctx.clip();
    for (let row = 0; row < 6; row++) {
      const yy = s.y + 44 + row * 46;
      if (yy > bottom) break;
      for (let x = s.x + 26 + (row % 2) * 28; x < s.x + s.w - 8; x += 58) {
        const light = (Math.floor((x - s.x + row * 7) / 58) + row) % 2 === 0;
        ctx.fillStyle = light ? 'rgba(255,255,255,0.075)' : 'rgba(52,32,63,0.075)';
        circle(ctx, x, yy, 5.5 + hash(x * 0.13 + row) * 2.5);
        ctx.fill();
      }
    }
    ctx.restore();

    // Контур.
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    topRR(ctx, s.x, s.y, s.w, height, radius);
    ctx.stroke();

    // Кремовая/зелёная глазурь сверху с потёками.
    this.drawIcingStrip(
      ctx,
      s.x,
      s.y,
      s.w,
      isStep ? '#ffb3c1' : '#9adf68',
      isStep ? '#ff7896' : '#61b54a',
      s.x * 0.017,
    );
  }

  /** Призрак исчезнувшего блока: видно, где он появится снова. */
  private drawBlinkGhost(ctx: CanvasRenderingContext2D, s: Solid): void {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = '#fff7e4';
    ctx.lineWidth = 3;
    rr(ctx, s.x, s.y, s.w, s.h + 6, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ffe0a3';
    rr(ctx, s.x, s.y, s.w, s.h + 6, 7);
    ctx.fill();
    ctx.restore();
  }

  /** Движущиеся платформы и льфты: рисуем по текущим позициям из игры. */
  private drawMovers(ctx: CanvasRenderingContext2D, game: Game): void {
    for (const m of game.movers) {
      const s: Solid = {
        x: m.x,
        y: m.y,
        w: m.def.w,
        h: m.def.h,
        kind: m.def.kind === 'lift' ? 'stone' : 'plank',
      };
      if (m.def.kind === 'lift') {
        // Тросы и блоки подъёмника.
        ctx.save();
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        for (const cx of [m.x + 26, m.x + m.def.w - 26]) {
          ctx.beginPath();
          ctx.moveTo(cx, m.y - 4);
          ctx.lineTo(cx, Math.max(8, m.y - 110));
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.strokeStyle = '#cfdde3';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([8, 6]);
        for (const cx of [m.x + 26, m.x + m.def.w - 26]) {
          ctx.beginPath();
          ctx.moveTo(cx, m.y - 4);
          ctx.lineTo(cx, Math.max(8, m.y - 110));
          ctx.stroke();
        }
        ctx.restore();
        this.drawSolid(ctx, s);
        // Стрелки «вверх-вниз» на борту лифта.
        ctx.save();
        ctx.fillStyle = '#ffe36e';
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.4;
        const my = m.y + m.def.h + 8;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(m.x + m.def.w / 2 + dir * 12, my);
          ctx.lineTo(m.x + m.def.w / 2 + dir * 12 - 5, my + 8);
          ctx.lineTo(m.x + m.def.w / 2 + dir * 12 + 5, my + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.save();
        this.drawSolid(ctx, s);
        // Карамельные заклёпки на концах платформы.
        ctx.fillStyle = '#ff8fa9';
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.2;
        for (const cx of [m.x + 12, m.x + m.def.w - 12]) {
          circle(ctx, cx, m.y + m.def.h / 2, 3.4);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  /** Секретные звёзды, которые ещё не собраны. */
  private drawSecrets(ctx: CanvasRenderingContext2D, game: Game): void {
    const defs = game.level.secrets ?? [];
    for (let i = 0; i < defs.length; i++) {
      if (game.secretCollected[i]) continue;
      const s = defs[i]!;
      const bob = Math.sin(game.worldTime * 2.6 + i * 1.7) * 5;
      const pulse = 0.5 + 0.5 * Math.sin(game.worldTime * 4.2 + i);
      const cy = s.y + bob;
      ctx.save();
      const glow = ctx.createRadialGradient(s.x, cy, 2, s.x, cy, 48);
      glow.addColorStop(0, `rgba(255, 227, 110, ${0.5 + pulse * 0.28})`);
      glow.addColorStop(1, 'rgba(255, 227, 110, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, cy, 48, 0, TAU);
      ctx.fill();

      ctx.translate(s.x, cy);
      ctx.rotate(Math.sin(game.worldTime * 1.5 + i) * 0.2);
      starPath(ctx, 0, 0, 18, 8.5);
      ctx.fillStyle = '#ffe36e';
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      circle(ctx, -5, -5.5, 3);
      ctx.fill();
      ctx.restore();

      // Искры вокруг звезды.
      for (let k = 0; k < 3; k++) {
        const a = game.worldTime * 1.4 + k * 2.1 + i;
        const rr2 = 30 + 4 * Math.sin(a * 1.7);
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(game.worldTime * 5 + k);
        ctx.fillStyle = '#fff7e4';
        starPath(ctx, s.x + Math.cos(a) * rr2, cy + Math.sin(a) * rr2 * 0.6, 4, 1.8, 4);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawIcingStrip(
    ctx: CanvasRenderingContext2D,
    x: number,
    topY: number,
    w: number,
    colorTop: string,
    colorBottom: string,
    phase: number,
  ): void {
    const h = 13;
    const r = 14;
    const drips = Math.max(1, Math.round(w / 34));
    const step = w / drips;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, topY);
    ctx.lineTo(x + w - r, topY);
    ctx.quadraticCurveTo(x + w, topY, x + w, topY + r);
    ctx.lineTo(x + w, topY + h);
    for (let i = drips - 1; i >= 0; i--) {
      const xRight = x + (i + 1) * step;
      const xMid = x + (i + 0.5) * step;
      const xLeft = x + i * step;
      const depth = 7 + 4.5 * hash(i * 2.37 + phase * 9.1) + 2 * Math.sin(i * 1.3 + phase * 3);
      ctx.quadraticCurveTo(xRight, topY + h + depth * 0.15, xMid, topY + h + depth * 0.6);
      ctx.quadraticCurveTo(xLeft, topY + h + depth * 1.08, xLeft, topY + h);
    }
    ctx.lineTo(x, topY + r);
    ctx.quadraticCurveTo(x, topY, x + r, topY);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, topY, 0, topY + h + 16);
    g.addColorStop(0, colorTop);
    g.addColorStop(1, colorBottom);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 16, topY + 5);
    ctx.lineTo(x + w - 16, topY + 5);
    ctx.stroke();

    // Посыпка на глазури.
    if (w > 130) {
      for (let x0 = x + 24; x0 < x + w - 20; x0 += 47) {
        const sy = topY + 9 + hash(x0 * 0.19) * 4;
        ctx.save();
        ctx.translate(x0, sy);
        ctx.rotate(hash(x0 * 0.31) * 3 - 1.5);
        ctx.fillStyle = ['#fff7e4', '#ffd35a', '#ff8ea8'][Math.floor(hash(x0) * 3) % 3]!;
        rr(ctx, -4, -1.6, 8, 3.2, 1.6);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawPlank(ctx: CanvasRenderingContext2D, s: Solid): void {
    ctx.save();
    ctx.fillStyle = 'rgba(52,32,63,0.18)';
    rr(ctx, s.x + 5, s.y + s.h - 1, s.w - 4, 7, 4);
    ctx.fill();

    const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
    g.addColorStop(0, '#ffd38a');
    g.addColorStop(1, '#dd9848');
    ctx.fillStyle = g;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, s.x, s.y, s.w, s.h, 6);
    ctx.fill();
    ctx.stroke();

    // Вафельная сетка.
    ctx.save();
    rr(ctx, s.x, s.y, s.w, s.h, 6);
    ctx.clip();
    ctx.strokeStyle = 'rgba(130, 76, 32, 0.45)';
    ctx.lineWidth = 2;
    for (let x = s.x + 9; x < s.x + s.w; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, s.y);
      ctx.lineTo(x - 6, s.y + s.h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(s.x, s.y + s.h * 0.55);
    ctx.lineTo(s.x + s.w, s.y + s.h * 0.55);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x + 8, s.y + 3);
    ctx.lineTo(s.x + s.w - 8, s.y + 3);
    ctx.stroke();

    // Верёвочные подвесы по краям.
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x + 8, s.y);
    ctx.lineTo(s.x + 8, s.y - 20);
    ctx.moveTo(s.x + s.w - 8, s.y);
    ctx.lineTo(s.x + s.w - 8, s.y - 20);
    ctx.stroke();
    ctx.fillStyle = '#ffe36e';
    circle(ctx, s.x + 8, s.y - 22, 4);
    ctx.fill();
    circle(ctx, s.x + s.w - 8, s.y - 22, 4);
    ctx.fill();
    ctx.restore();
  }

  private drawStone(ctx: CanvasRenderingContext2D, s: Solid): void {
    ctx.save();
    const g = ctx.createLinearGradient(0, s.y, 0, s.y + s.h);
    g.addColorStop(0, '#ffd28c');
    g.addColorStop(1, '#d6964c');
    ctx.fillStyle = g;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, s.x, s.y, s.w, s.h + 6, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff8fa9';
    rr(ctx, s.x + 5, s.y - 2, s.w - 10, 8, 4);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    rr(ctx, s.x + 12, s.y + 2, s.w - 24, 2.5, 1.5);
    ctx.fill();
    ctx.restore();
  }

  private drawSlope(ctx: CanvasRenderingContext2D, sl: Slope): void {
    const dx = sl.x2 - sl.x1;
    const dy = sl.y2 - sl.y1;
    const len = Math.hypot(dx, dy);
    const nx = dy / len;
    const ny = -dx / len;
    const thick = 16;

    ctx.save();
    // Тень под доской.
    ctx.strokeStyle = 'rgba(52,32,63,0.16)';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(sl.x1 + 8, sl.y1 + 10);
    ctx.lineTo(sl.x2 + 8, sl.y2 + 10);
    ctx.stroke();

    // Сама доска.
    ctx.beginPath();
    ctx.moveTo(sl.x1, sl.y1);
    ctx.lineTo(sl.x2, sl.y2);
    ctx.lineTo(sl.x2 - nx * thick, sl.y2 - ny * thick);
    ctx.lineTo(sl.x1 - nx * thick, sl.y1 - ny * thick);
    ctx.closePath();
    const g = ctx.createLinearGradient(sl.x1, sl.y1, sl.x2, sl.y2);
    g.addColorStop(0, '#ffd58f');
    g.addColorStop(0.5, '#efb662');
    g.addColorStop(1, '#d8954e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Поперечные планки.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sl.x1, sl.y1);
    ctx.lineTo(sl.x2, sl.y2);
    ctx.lineTo(sl.x2 - nx * thick, sl.y2 - ny * thick);
    ctx.lineTo(sl.x1 - nx * thick, sl.y1 - ny * thick);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = 'rgba(120, 70, 32, 0.38)';
    ctx.lineWidth = 2.5;
    const step = 24;
    for (let d = 10; d < len; d += step) {
      const px = sl.x1 + (dx / len) * d;
      const py = sl.y1 + (dy / len) * d;
      ctx.beginPath();
      ctx.moveTo(px + nx * 3, py + ny * 3);
      ctx.lineTo(px - nx * (thick - 3), py - ny * (thick - 3));
      ctx.stroke();
    }
    ctx.restore();

    // Светлая кромка.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sl.x1 + 8, sl.y1 - ny * 4.2);
    ctx.lineTo(sl.x2 - 8, sl.y2 - ny * 4.2);
    ctx.stroke();

    // Круглые шляпки гвоздей по краям.
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.4;
    for (const d of [8, len - 8]) {
      const px = sl.x1 + (dx / len) * d - nx * 8;
      const py = sl.y1 + (dy / len) * d - ny * 8;
      circle(ctx, px, py, 3.6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGarlands(ctx: CanvasRenderingContext2D, game: Game): void {
    const t = game.worldTime;
    const drawString = (x1: number, x2: number, y1: number, y2: number, sag: number, colors: string[], seed: number): void => {
      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag, x2, y2);
      ctx.stroke();
      const count = 9;
      for (let i = 0; i < count; i++) {
        const k = (i + 0.5) / count;
        const cx = (1 - k) * (1 - k) * x1 + 2 * (1 - k) * k * ((x1 + x2) / 2) + k * k * x2;
        const cy = (1 - k) * (1 - k) * y1 + 2 * (1 - k) * k * (((y1 + y2) / 2) + sag) + k * k * y2;
        const sway = Math.sin(t * 1.8 + i + seed) * 0.07;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sway);
        ctx.fillStyle = colors[i % colors.length]!;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    const festive = ['#ff6b7d', '#ffd35a', '#6fd9ea', '#a4dd68', '#c49bff'];
    for (const g of game.level.garlands ?? []) {
      drawString(g.x1, g.x2, g.y1, g.y2, g.sag, festive, g.seed);
    }
  }

  // ───────────────────────── Ворота, плиты, крюк, финиш, знаки ─────────────────────────

  private drawGate(ctx: CanvasRenderingContext2D, game: Game): void {
    const g = game.level.gate;
    const open = game.gate.open;
    const groundY = game.level.plateGroundY;

    ctx.save();
    // Направляющие-стойки.
    ctx.fillStyle = '#3d5867';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, g.x - 11, g.y - 8, 11, g.h + 8, 4);
    ctx.fill();
    ctx.stroke();
    rr(ctx, g.x + g.w, g.y - 8, 11, g.h + 8, 4);
    ctx.fill();
    ctx.stroke();

    // Полотно двери скользит вверх и прячется в кожухе.
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.x - 4, g.y, g.w + 8, g.h + 2);
    ctx.clip();
    const doorTop = g.y - g.h * open;
    const doorBottom = doorTop + g.h;

    const metal = ctx.createLinearGradient(g.x, 0, g.x + g.w, 0);
    metal.addColorStop(0, '#6fa4b5');
    metal.addColorStop(0.45, '#4f8092');
    metal.addColorStop(1, '#34596b');
    ctx.fillStyle = metal;
    rr(ctx, g.x, doorTop, g.w, g.h, 6);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Заклёпки и поперечины.
    for (let y = doorTop + 24; y < doorBottom - 20; y += 46) {
      ctx.strokeStyle = 'rgba(20, 42, 56, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(g.x + 3, y);
      ctx.lineTo(g.x + g.w - 3, y);
      ctx.stroke();
      ctx.fillStyle = '#d7edf2';
      circle(ctx, g.x + 9, y - 8, 2.4);
      ctx.fill();
      circle(ctx, g.x + g.w - 9, y - 8, 2.4);
      ctx.fill();
    }

    // Окошко-иллюминатор с тортиком.
    ctx.fillStyle = '#ffeaa9';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    circle(ctx, g.x + g.w / 2, doorTop + 58, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff6b7d';
    rr(ctx, g.x + g.w / 2 - 6, doorTop + 55, 12, 8, 2.5);
    ctx.fill();
    ctx.fillStyle = '#ff4d62';
    circle(ctx, g.x + g.w / 2, doorTop + 53, 2.5);
    ctx.fill();

    // Жёлто-чёрная предупреждающая полоса внизу.
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.x + 3, doorBottom - 32, g.w - 6, 26);
    ctx.clip();
    ctx.fillStyle = '#ffd35a';
    ctx.fillRect(g.x, doorBottom - 34, g.w, 30);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 6;
    for (let x = g.x - 30; x < g.x + g.w + 20; x += 15) {
      ctx.beginPath();
      ctx.moveTo(x, doorBottom - 2);
      ctx.lineTo(x + 20, doorBottom - 36);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(g.x + 3, doorBottom - 32, g.w - 6, 26);
    ctx.restore();

    // Кожух сверху.
    ctx.fillStyle = '#4b6e7d';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    rr(ctx, g.x - 17, g.housingY, g.w + 34, 32, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe36e';
    for (const bx of [g.x - 8, g.x + g.w + 8]) {
      circle(ctx, bx, g.housingY + 16, 3.4);
      ctx.fill();
    }
    ctx.fillStyle = '#fff7e4';
    ctx.font = '900 11px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.mode === 'both' ? 'ВМЕСТЕ' : 'ВОРОТА', g.x + g.w / 2, g.housingY + 17);

    // Индикатор «открыто».
    if (open > 0.82) {
      ctx.globalAlpha = 0.75 + Math.sin(game.worldTime * 7) * 0.2;
      ctx.fillStyle = '#8ee36a';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      rr(ctx, g.x - 6, groundY - 9, g.w + 12, 12, 6);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#24512f';
      ctx.font = '900 11px "Trebuchet MS", sans-serif';
      ctx.fillText('ОТКРЫТО', g.x + g.w / 2, groundY - 1);
    }
    ctx.restore();
  }

  private drawPlates(ctx: CanvasRenderingContext2D, game: Game): void {
    const gy = game.level.plateGroundY;
    const g = game.level.gate;
    game.level.plates.forEach((plate, i) => {
      const st = game.plateState[i]!;
      const left = plate.x - plate.w / 2;
      const top = gy - 10 + st.amount * 5;

      // Кабель от плиты к воротам.
      ctx.save();
      const cableEnd = plate.x < g.x ? g.x - 12 : g.x + g.w + 12;
      ctx.strokeStyle = st.pressed ? 'rgba(142, 227, 106, 0.9)' : 'rgba(52, 32, 63, 0.28)';
      ctx.lineWidth = st.pressed ? 4 : 3;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = st.pressed ? -game.worldTime * 46 : 0;
      ctx.beginPath();
      ctx.moveTo(plate.x, gy - 3);
      ctx.quadraticCurveTo((plate.x + cableEnd) / 2, gy - 16, cableEnd, gy - 4);
      ctx.stroke();
      ctx.restore();

      // Основание.
      ctx.save();
      ctx.fillStyle = 'rgba(52,32,63,0.24)';
      rr(ctx, left - 8, gy - 6, plate.w + 16, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#4b4053';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3.5;
      rr(ctx, left - 7, gy - 9, plate.w + 14, 11, 5);
      ctx.fill();
      ctx.stroke();

      // Сама нажимная плита.
      const grad = ctx.createLinearGradient(0, top, 0, top + 12);
      if (st.pressed) {
        grad.addColorStop(0, '#b9f58e');
        grad.addColorStop(1, '#6fca4c');
      } else {
        grad.addColorStop(0, '#ffe58a');
        grad.addColorStop(1, '#f4bd3d');
      }
      ctx.fillStyle = grad;
      rr(ctx, left, top, plate.w, 12, 6);
      ctx.fill();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3.6;
      ctx.stroke();

      // Следы ног.
      ctx.fillStyle = 'rgba(52, 32, 63, 0.55)';
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(plate.x + dir * 15, top + 5.2);
        ctx.rotate(dir * 0.12);
        ellipse(ctx, 0, 0, 5.5, 2.8);
        ctx.fill();
        ctx.restore();
      }

      // Буква плиты.
      ctx.fillStyle = st.pressed ? '#2f6b23' : '#7a4a18';
      ctx.font = '900 12px "Arial Black", "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(plate.id, plate.x, gy - 25);

      if (st.pressed) {
        ctx.globalAlpha = 0.5 + Math.sin(game.worldTime * 9) * 0.2;
        ctx.strokeStyle = '#c8ff9f';
        ctx.lineWidth = 4;
        rr(ctx, left - 7, top - 6, plate.w + 14, 22, 10);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  private drawHookGantry(ctx: CanvasRenderingContext2D, game: Game): void {
    const hook = game.level.hook;
    if (!hook) return;
    const bankTop = 370;
    ctx.save();

    // Опоры по краям пропасти.
    for (const px of [hook.beamX1, hook.beamX2]) {
      ctx.fillStyle = '#d99a50';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 4;
      rr(ctx, px - 8, hook.beamY + 8, 16, bankTop - hook.beamY - 6, 5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      for (let y = hook.beamY + 34; y < bankTop - 12; y += 42) {
        ctx.beginPath();
        ctx.moveTo(px - 4, y);
        ctx.lineTo(px + 4, y + 12);
        ctx.stroke();
      }
    }

    // Балка в красно-белую карамельную полоску.
    const bx = hook.beamX1 - 12;
    const bw = hook.beamX2 - hook.beamX1 + 24;
    ctx.save();
    rr(ctx, bx, hook.beamY, bw, 17, 8);
    ctx.fillStyle = '#fff5e4';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = '#ff718d';
    ctx.lineWidth = 11;
    for (let x = bx - 30; x < bx + bw + 30; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, hook.beamY - 4);
      ctx.lineTo(x + 24, hook.beamY + 22);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    rr(ctx, bx, hook.beamY, bw, 17, 8);
    ctx.stroke();

    // Тележка и цепь.
    ctx.fillStyle = '#4b6e7d';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, hook.x - 21, hook.beamY + 15, 42, 15, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd35a';
    circle(ctx, hook.x - 11, hook.beamY + 31, 4.5);
    ctx.fill();
    ctx.stroke();
    circle(ctx, hook.x + 11, hook.beamY + 31, 4.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(hook.x, hook.beamY + 34);
    ctx.lineTo(hook.x, hook.y - 10);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#cfdde3';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(hook.x, hook.beamY + 34);
    ctx.lineTo(hook.x, hook.y - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Крюк.
    const hooked = game.cargo.hooked;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(hook.x, hook.y - 11, 11, Math.PI * 0.05, Math.PI * 1.2);
    ctx.stroke();
    ctx.strokeStyle = hooked ? '#ffe36e' : '#d5e2e8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(hook.x, hook.y - 11, 11, Math.PI * 0.05, Math.PI * 1.2);
    ctx.stroke();
    ctx.fillStyle = hooked ? '#ffe36e' : '#cfdde3';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    circle(ctx, hook.x, hook.y, 7);
    ctx.fill();
    ctx.stroke();

    if (hooked) {
      ctx.globalAlpha = 0.45 + Math.sin(game.worldTime * 6) * 0.2;
      ctx.strokeStyle = '#ffe36e';
      ctx.lineWidth = 4;
      circle(ctx, hook.x, hook.y, 17 + Math.sin(game.worldTime * 6) * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  private drawFinish(ctx: CanvasRenderingContext2D, game: Game): void {
    const f = game.level.finish;
    const t = game.worldTime;
    const gy = f.groundY;
    const poleTop = gy - 232;

    ctx.save();
    // Финишная клетчатая дорожка.
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.triggerX - 6, gy - 3, 132, 12);
    ctx.clip();
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = (i + row) % 2 === 0 ? '#fff7e4' : '#34203f';
        ctx.fillRect(f.triggerX - 6 + i * 12, gy - 3 + row * 6, 12, 6);
      }
    }
    ctx.restore();

    // Флажки-гирлянда между столбами.
    const leftPole = f.bannerX - 100;
    const rightPole = f.bannerX + 100;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(leftPole, poleTop + 4);
    ctx.quadraticCurveTo(f.bannerX, poleTop + 22, rightPole, poleTop + 4);
    ctx.stroke();
    const flagColors = ['#ff6b7d', '#ffd35a', '#6fd9ea', '#a4dd68'];
    for (let i = 0; i < 7; i++) {
      const k = (i + 0.5) / 7;
      const fx = (1 - k) * (1 - k) * leftPole + 2 * (1 - k) * k * f.bannerX + k * k * rightPole;
      const fy = (1 - k) * (1 - k) * (poleTop + 4) + 2 * (1 - k) * k * (poleTop + 22) + k * k * (poleTop + 4);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(t * 2.1 + i) * 0.08);
      ctx.fillStyle = flagColors[i % flagColors.length]!;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Столбы.
    for (const px of [leftPole, rightPole]) {
      ctx.fillStyle = '#fff5e4';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 4;
      rr(ctx, px - 7, poleTop, 14, gy - poleTop, 6);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      rr(ctx, px - 7, poleTop, 14, gy - poleTop, 6);
      ctx.clip();
      ctx.strokeStyle = '#ff718d';
      ctx.lineWidth = 8;
      for (let y = poleTop - 6; y < gy + 10; y += 24) {
        ctx.beginPath();
        ctx.moveTo(px - 9, y + 12);
        ctx.lineTo(px + 9, y - 4);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#ffd35a';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      circle(ctx, px, poleTop - 2, 8);
      ctx.fill();
      ctx.stroke();
    }

    // Баннер «ФИНИШ».
    ctx.save();
    ctx.translate(f.bannerX, poleTop + 48);
    ctx.rotate(Math.sin(t * 1.6) * 0.015);
    ctx.fillStyle = 'rgba(52,32,63,0.2)';
    rr(ctx, -84, -21, 176, 50, 12);
    ctx.fill();
    ctx.fillStyle = '#2aa9c7';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    rr(ctx, -88, -26, 176, 50, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd35a';
    rr(ctx, -78, -18, 156, 34, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = '900 27px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ФИНИШ', 0, 0);
    ctx.restore();

    // Пряничная кондитерская с дверью.
    const dx = f.doorX - 24;
    ctx.save();
    ctx.translate(dx, gy);
    ctx.fillStyle = 'rgba(52,32,63,0.16)';
    ellipse(ctx, 6, 4, 104, 12);
    ctx.fill();
    ctx.fillStyle = '#c98550';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4.5;
    const bodyW = 176;
    const bodyH = 150;
    rr(ctx, -bodyW / 2, -bodyH, bodyW, bodyH, 12);
    ctx.fill();
    ctx.stroke();
    // Крыша-глазурь.
    ctx.fillStyle = '#fff4e2';
    ctx.beginPath();
    ctx.moveTo(-bodyW / 2 - 14, -bodyH + 6);
    ctx.quadraticCurveTo(0, -bodyH - 70, bodyW / 2 + 14, -bodyH + 6);
    ctx.quadraticCurveTo(bodyW / 2 - 10, -bodyH - 10, 0, -bodyH - 14);
    ctx.quadraticCurveTo(-bodyW / 2 + 10, -bodyH - 10, -bodyW / 2 - 14, -bodyH + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Розовые потёки на крыше.
    ctx.strokeStyle = '#ff8ea8';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-68, -bodyH - 10);
    ctx.quadraticCurveTo(-44, -bodyH - 30, -24, -bodyH - 12);
    ctx.quadraticCurveTo(0, -bodyH - 34, 22, -bodyH - 14);
    ctx.quadraticCurveTo(46, -bodyH - 32, 68, -bodyH - 12);
    ctx.stroke();
    // Дверь.
    ctx.fillStyle = '#7b4038';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    const doorW = 58;
    const doorH = 98;
    rr(ctx, -doorW / 2, -doorH, doorW, doorH, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd35a';
    circle(ctx, 16, -48, 5);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.2;
    circle(ctx, 16, -48, 5);
    ctx.stroke();
    // Окошко.
    ctx.fillStyle = '#ffeaa9';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    circle(ctx, 0, -doorH - 18, 17);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -doorH - 35);
    ctx.lineTo(0, -doorH - 1);
    ctx.moveTo(-17, -doorH - 18);
    ctx.lineTo(17, -doorH - 18);
    ctx.stroke();
    // Вывеска.
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    rr(ctx, -62, -bodyH - 62, 124, 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = '900 10.5px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('КОНДИТЕРСКАЯ', 0, -bodyH - 50);
    ctx.restore();

    // Стрелки у финиша.
    for (let i = 0; i < 3; i++) {
      const bob = Math.sin(t * 4 + i * 0.8) * 5;
      ctx.save();
      ctx.translate(f.triggerX + 42 + i * 24, gy - 78 + bob);
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(3, 0);
      ctx.lineTo(-7, 9);
      ctx.stroke();
      ctx.strokeStyle = '#ffe36e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(3, 0);
      ctx.lineTo(-7, 9);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSigns(ctx: CanvasRenderingContext2D, game: Game): void {
    for (let i = 0; i < game.level.signs.length; i++) {
      const sign = game.level.signs[i]!;
      this.drawSign(ctx, game, sign, i);
    }
  }

  private drawSign(ctx: CanvasRenderingContext2D, game: Game, sign: Sign, seed: number): void {
    const lineH = 20;
    const boardH = sign.lines.length * lineH + 18;
    const boardTop = sign.y;
    const boardBottom = boardTop + boardH;

    // Ищем землю под знаком, чтобы нарисовать столбик.
    let groundY = 600;
    for (const s of game.level.solids) {
      if (sign.x >= s.x && sign.x <= s.x + s.w && s.y >= boardBottom - 6 && s.y < groundY + 1) {
        groundY = s.y;
      }
    }
    for (const sl of game.level.slopes) {
      if (sign.x >= sl.x1 && sign.x <= sl.x2) {
        const t = (sign.x - sl.x1) / (sl.x2 - sl.x1);
        const y = sl.y1 + (sl.y2 - sl.y1) * t;
        if (y >= boardBottom - 6 && y < groundY + 1) groundY = y;
      }
    }
    if (groundY < boardBottom) groundY = boardBottom + 40;

    const tilt = (hash(seed * 5.3 + 1) - 0.5) * 0.035;
    ctx.save();
    ctx.translate(sign.x, boardTop + boardH / 2);
    ctx.rotate(tilt);
    const x = -sign.w / 2;
    const y = -boardH / 2;

    // Столбик.
    ctx.fillStyle = '#cf8f52';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    rr(ctx, -5, boardH / 2 - 5, 10, groundY - boardTop - boardH + 6, 4);
    ctx.fill();
    ctx.stroke();

    // Дощечка с лёгкой тенью.
    ctx.fillStyle = 'rgba(52,32,63,0.18)';
    rr(ctx, x + 5, y + 6, sign.w, boardH, 13);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, x, y, sign.w, boardH, 13);
    ctx.fill();
    ctx.stroke();

    // Гвоздики.
    ctx.fillStyle = '#cf8f52';
    for (const gx of [x + 13, x + sign.w - 13]) {
      circle(ctx, gx, y + 11, 3);
      ctx.fill();
    }

    // Текст.
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < sign.lines.length; i++) {
      ctx.font =
        i === 0
          ? '900 15.5px "Arial Black", "Trebuchet MS", sans-serif'
          : '800 12.8px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText(sign.lines[i]!, 0, y + 21 + i * lineH);
    }
    ctx.restore();
  }

  private drawCheckpointFlags(ctx: CanvasRenderingContext2D, game: Game): void {
    // Небольшие флажки-вешки у контрольных точек (кроме старта и финишной).
    const cps = game.level.checkpoints;
    for (let i = 1; i < cps.length - 1; i++) {
      const cp = cps[i]!;
      const px = cp.cargo[0] + 78;
      const gy = cp.cargo[1] + CARGO.radius;
      const reached = game.checkpointIndex >= i;
      const sway = Math.sin(game.worldTime * 2.4 + i) * 3;
      ctx.save();
      ctx.translate(px, gy);
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -54);
      ctx.stroke();
      ctx.fillStyle = reached ? '#ffd35a' : 'rgba(255, 247, 228, 0.55)';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(26 + sway, -45);
      ctx.lineTo(0, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = reached ? '#ffd35a' : 'rgba(255,247,228,0.6)';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.2;
      circle(ctx, 0, -56, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ───────────────────────── Тени, верёвки, торт, персонажи ─────────────────────────

  private groundBelow(game: Game, x: number, fromY: number): number | null {
    let best: number | null = null;
    for (const s of game.level.solids) {
      if (x >= s.x - 6 && x <= s.x + s.w + 6 && s.y >= fromY - 8) {
        if (best == null || s.y < best) best = s.y;
      }
    }
    for (const sl of game.level.slopes) {
      if (x >= sl.x1 && x <= sl.x2) {
        const t = (x - sl.x1) / (sl.x2 - sl.x1);
        const y = sl.y1 + (sl.y2 - sl.y1) * t;
        if (y >= fromY - 8 && (best == null || y < best)) best = y;
      }
    }
    return best;
  }

  private drawShadows(ctx: CanvasRenderingContext2D, game: Game): void {
    // Тень торта.
    if (!game.cargo.broken) {
      const c = game.cargo.center;
      const ground = this.groundBelow(game, c.x, c.y + 8);
      if (ground != null) {
        const dist = clamp(ground - c.y, 0, 340);
        const alpha = 0.22 * (1 - dist / 380);
        if (alpha > 0.01) {
          ctx.fillStyle = `rgba(35, 17, 45, ${alpha.toFixed(3)})`;
          ellipse(ctx, c.x, ground + 3, 54 + dist * 0.06, 8 + dist * 0.012);
          ctx.fill();
        }
      }
    }
    // Тени игроков.
    for (const p of game.players) {
      const dist = clamp(p.shadowY - p.y, 0, 280);
      const alpha = 0.2 * (1 - dist / 300);
      if (alpha > 0.01) {
        ctx.fillStyle = `rgba(35, 17, 45, ${alpha.toFixed(3)})`;
        ellipse(ctx, p.x, p.shadowY + 3, 21 - dist * 0.025, 6.5);
        ctx.fill();
      }
    }
  }

  private drawRopes(ctx: CanvasRenderingContext2D, game: Game): void {
    const cargo = game.cargo;
    if (cargo.broken) return;

    for (let i = 0; i < 2; i++) {
      const player = cargo.ropes[i];
      if (!player) continue;
      const hand = player.hand;
      const handle = cargo.endpoints[i]!;
      const dx = handle.x - hand.x;
      const dy = handle.y - hand.y;
      const dist = Math.hypot(dx, dy);
      const slack = Math.max(0, CARGO.rope - dist);
      const midX = (hand.x + handle.x) / 2;
      const midY = (hand.y + handle.y) / 2;
      const sag = 4 + slack * 0.38;
      const weak = player.ropeLoad > 0.58 || player.gripStrength < 0.42;

      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      ctx.quadraticCurveTo(midX, midY + sag, handle.x, handle.y);
      ctx.stroke();
      ctx.strokeStyle = weak ? (player.gripStrength < 0.28 ? '#ff6b6b' : '#ffb347') : '#f2d49b';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      ctx.quadraticCurveTo(midX, midY + sag, handle.x, handle.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      ctx.quadraticCurveTo(midX, midY + sag, handle.x, handle.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // Узел на краю подноса.
      ctx.fillStyle = '#ffd35a';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.6;
      circle(ctx, handle.x, handle.y, 4.2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (cargo.hooked) {
      const hook = game.level.hook!;
      const c = cargo.center;
      const sx = hook.x;
      const sy = hook.y + 5;
      ctx.save();
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(c.x, c.y - 30);
      ctx.stroke();
      ctx.strokeStyle = '#f2d49b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(c.x, c.y - 30);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(c.x, c.y - 30);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  private drawCargo(ctx: CanvasRenderingContext2D, game: Game): void {
    const cargo = game.cargo;
    if (cargo.broken) {
      this.drawBrokenCake(ctx, game);
      return;
    }
    const c = cargo.center;
    const t = game.worldTime;
    const shake = cargo.shake;
    const ox = Math.sin(t * 71 + c.x * 0.05) * shake * 4.2;
    const oy = Math.cos(t * 57 + c.x * 0.03) * shake * 2.6;
    const wobble = Math.sin(t * 64 + c.x * 0.04) * shake * 0.035;

    ctx.save();
    ctx.translate(c.x + ox, c.y + oy);
    ctx.rotate(cargo.angle + wobble);
    this.drawCakeBody(ctx, cargo.integrity, cargo.hitFlash, t);
    ctx.restore();
  }

  private drawCakeBody(
    ctx: CanvasRenderingContext2D,
    integrity: number,
    hitFlash: number,
    time: number,
  ): void {
    const ink = COLORS.ink;

    // Поднос.
    ctx.fillStyle = '#bd7f42';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.4;
    rr(ctx, -59, 9, 118, 11, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, -51, 11, 102, 2.6, 1.3);
    ctx.fill();

    // Нижний корж.
    ctx.fillStyle = '#e8a552';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    rr(ctx, -52, -5, 104, 15, 5);
    ctx.fill();
    ctx.stroke();
    // Крем.
    ctx.fillStyle = '#fff3dd';
    rr(ctx, -53, -9, 106, 6, 3);
    ctx.fill();
    // Средний корж.
    ctx.fillStyle = '#f8d28b';
    rr(ctx, -52, -22, 104, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3dd';
    rr(ctx, -53, -26, 106, 6, 3);
    ctx.fill();
    // Верхний корж.
    ctx.fillStyle = '#ebb45f';
    rr(ctx, -51, -38, 102, 15, 5);
    ctx.fill();
    ctx.stroke();

    // Точечки на коржах.
    ctx.fillStyle = 'rgba(150, 86, 36, 0.32)';
    for (const [dx, dy] of [[-36, 2], [-12, 4], [16, 1], [38, 5], [-32, -16], [4, -14], [34, -16]]) {
      circle(ctx, dx, dy, 1.8);
      ctx.fill();
    }

    // Глазурь сверху с потёками.
    ctx.fillStyle = '#fff6e8';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-52, -37);
    ctx.quadraticCurveTo(-56, -48, -42, -49);
    ctx.lineTo(42, -49);
    ctx.quadraticCurveTo(56, -48, 52, -37);
    ctx.lineTo(52, -31);
    for (let i = 0; i < 6; i++) {
      const xr = 52 - i * 17.4;
      const xm = xr - 8.7;
      const xl = xr - 17.4;
      const depth = 5 + 3.5 * hash(i * 2.3 + 5);
      ctx.quadraticCurveTo(xr, -31 + depth * 0.2, xm, -31 + depth * 0.65);
      ctx.quadraticCurveTo(xl, -31 + depth * 1.1, xl, -31);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Розовая глазурь-зигзаг.
    ctx.strokeStyle = '#ff8fa8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const x = -42 + i * 8.4;
      const y = -42 + (i % 2 === 0 ? 0 : 3.6);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Вишенки.
    const cherries: number[] = integrity < 55 ? [-38, 38] : [-38, 0, 38];
    for (let ci = 0; ci < cherries.length; ci++) {
      const cx = cherries[ci]!;
      const bob = Math.sin(time * 3 + ci * 1.7) * 0.5;
      ctx.strokeStyle = '#3d8b46';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, -55 + bob);
      ctx.quadraticCurveTo(cx + 4, -64 + bob, cx + 8, -63 + bob);
      ctx.stroke();
      ctx.fillStyle = '#ff4d62';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      circle(ctx, cx, -52 + bob, 6.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      circle(ctx, cx - 2, -54 + bob, 1.8);
      ctx.fill();
    }

    // Бумажный флажок «Наполеон».
    ctx.strokeStyle = '#b57a3e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(26, -48);
    ctx.lineTo(26, -72);
    ctx.stroke();
    ctx.fillStyle = '#ff6b7d';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(26, -72);
    ctx.lineTo(45, -66);
    ctx.lineTo(26, -60);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Глаза и рот — торт тоже всё понимает.
    const eyeY = -26;
    const worried = integrity < 60 && integrity >= 30;
    const scared = integrity < 30;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    for (const ex of [-14, 14]) {
      circle(ctx, ex, eyeY, scared ? 8.2 : 7.2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    if (scared) {
      circle(ctx, -14, eyeY + 1, 2.4);
      ctx.fill();
      circle(ctx, 14, eyeY + 1, 2.4);
      ctx.fill();
    } else {
      circle(ctx, -12.5, eyeY + (worried ? 1.5 : 0.5), 3.2);
      ctx.fill();
      circle(ctx, 15.5, eyeY + (worried ? 1.5 : 0.5), 3.2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      circle(ctx, -13.5, eyeY - 0.5, 1.1);
      ctx.fill();
      circle(ctx, 14.5, eyeY - 0.5, 1.1);
      ctx.fill();
    }

    // Брови.
    if (worried || scared) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-22, eyeY - 12);
      ctx.lineTo(-8, eyeY - (scared ? 15 : 9));
      ctx.moveTo(22, eyeY - 12);
      ctx.lineTo(8, eyeY - (scared ? 15 : 9));
      ctx.stroke();
    }

    // Рот.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    if (scared) {
      ctx.fillStyle = '#7d2a3d';
      ellipse(ctx, 0, -9.5, 4.2, 5.2 + Math.sin(time * 12) * 0.6);
      ctx.fill();
      ctx.stroke();
    } else if (worried) {
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.quadraticCurveTo(-3.5, -12, 0, -9);
      ctx.quadraticCurveTo(3.5, -6, 7, -9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -11, 7, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }

    // Трещины и повреждения.
    ctx.strokeStyle = '#8b5a31';
    ctx.lineWidth = 2.2;
    const crack = (x: number, y: number, s: number): void => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 5 * s, y + 6 * s);
      ctx.lineTo(x + 1 * s, y + 10 * s);
      ctx.lineTo(x + 7 * s, y + 15 * s);
      ctx.stroke();
    };
    if (integrity < 80) {
      crack(-36, -18, -1);
    }
    if (integrity < 62) {
      crack(34, -34, 1);
      crack(12, 0, 1);
    }
    if (integrity < 42) {
      crack(-20, -36, 1);
      crack(-44, 1, 1);
      // Стёкший крем.
      ctx.fillStyle = '#fff3dd';
      for (const [dx, dy, r] of [[44, 10, 6], [48, 15, 4], [-46, 8, 4.5]]) {
        circle(ctx, dx, dy, r);
        ctx.fill();
      }
      ctx.strokeStyle = '#e2c59a';
      ctx.lineWidth = 1.5;
      circle(ctx, -46, 8, 4.5);
      ctx.stroke();
    }
    if (integrity < 24) {
      crack(0, -45, 1);
      crack(-30, -5, 1);
      crack(26, -6, -1);
    }

    // Пластырь.
    if (integrity < 74) {
      ctx.save();
      ctx.translate(-35, -6);
      ctx.rotate(-0.25);
      ctx.fillStyle = '#ffe2b0';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      rr(ctx, -10, -4, 20, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c99a6b';
      circle(ctx, -3, 0, 1.2);
      ctx.fill();
      circle(ctx, 3, 0, 1.2);
      ctx.fill();
      ctx.restore();
    }

    if (hitFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.55, hitFlash * 0.5).toFixed(3)})`;
      rr(ctx, -54, -48, 108, 68, 14);
      ctx.fill();
    }
  }

  private drawBrokenCake(ctx: CanvasRenderingContext2D, game: Game): void {
    const cargo = game.cargo;
    const c = cargo.center;
    const t = cargo.breakTime;
    const alpha = clamp(1 - (t - 0.75) * 1.15, 0, 1);
    if (alpha <= 0) return;
    for (const side of [-1, 1] as const) {
      const dx = side * (14 + 122 * t);
      const dy = -290 * t + 700 * t * t;
      const rot = side * (0.35 + 2.7 * t);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x + dx, c.y + dy);
      ctx.rotate(cargo.angle + rot);
      ctx.beginPath();
      if (side === -1) ctx.rect(-70, -80, 70, 110);
      else ctx.rect(0, -80, 70, 110);
      ctx.clip();
      this.drawCakeBody(ctx, 12, 0.4, game.worldTime);
      ctx.restore();
    }
  }

  private resolveMood(game: Game, player: Player): string {
    if (game.state === 'won') return 'joy';
    if (game.state === 'lost') return 'scared';
    if (player.moodTimer > 0) return player.mood;
    if (game.cargo.integrity < 24 && game.state === 'playing') return 'worried';
    return 'idle';
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, game: Game, player: Player): void {
    const p = player;
    const pal = p.palette;
    const mood = this.resolveMood(game, p);
    const moving = p.onGround && Math.abs(p.vx) > 30;
    const stride = moving ? Math.sin(p.runPhase) * 9 : 0;
    const liftL = moving ? Math.max(0, Math.cos(p.runPhase)) * 5 : 0;
    const liftR = moving ? Math.max(0, -Math.cos(p.runPhase)) * 5 : 0;
    const bob = moving ? -Math.abs(Math.sin(p.runPhase)) * 2 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    const scaleX = 1 + (1 - p.squash) * 0.42;
    const scaleY = p.squash;
    ctx.scale(p.facing * scaleX, scaleY);
    ctx.translate(0, bob);

    // Ноги.
    const drawLeg = (hipX: number, footX: number, footY: number): void => {
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(hipX, -16);
      ctx.lineTo(footX, footY - 3);
      ctx.stroke();
      ctx.strokeStyle = pal.bodyDark;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(hipX, -16);
      ctx.lineTo(footX, footY - 3);
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 3;
      ellipse(ctx, footX + 3, footY - 2, 8, 5);
      ctx.fill();
      ctx.stroke();
    };
    if (p.onGround) {
      drawLeg(-8, -8 + stride, -liftL);
      drawLeg(8, 8 - stride, -liftR);
    } else {
      drawLeg(-8, -10, -6);
      drawLeg(8, 11, -9);
    }

    // Туловище.
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    rr(ctx, -18, -40, 36, 30, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ellipse(ctx, -8, -34, 7, 4);
    ctx.fill();

    // Фартук.
    ctx.fillStyle = pal.apron;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    rr(ctx, -11, -35, 22, 21, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(52,32,63,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.lineTo(5, -22);
    ctx.stroke();
    ctx.fillStyle = '#fff7e4';
    starPath(ctx, 0, -28.5, 3.4, 1.6);
    ctx.fill();

    // Голова.
    ctx.fillStyle = pal.skin;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    circle(ctx, 0, -49, 18.5);
    ctx.fill();
    ctx.stroke();

    // Румянец.
    ctx.fillStyle = 'rgba(255, 115, 125, 0.35)';
    ellipse(ctx, -11.5, -43, 4.6, 3);
    ctx.fill();
    ellipse(ctx, 11.5, -43, 4.6, 3);
    ctx.fill();

    this.drawFace(ctx, mood, p.holding);

    // Колпак повара.
    ctx.fillStyle = pal.hat;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.5;
    for (const [cx, cy, cr] of [[-11, -68, 9], [0, -73.5, 10.5], [11, -68, 9]] as const) {
      circle(ctx, cx, cy, cr);
      ctx.fill();
      ctx.stroke();
    }
    rr(ctx, -15, -65, 30, 9, 5);
    ctx.fill();
    ctx.stroke();
    // Складки колпака.
    ctx.strokeStyle = 'rgba(52,32,63,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -66);
    ctx.lineTo(-4, -60);
    ctx.moveTo(4, -66);
    ctx.lineTo(4, -60);
    ctx.stroke();

    // Значки скинов: звёздочка у «Звёздного», лента у «Золотого», вишенка у «Вишнёвого».
    if (p.skinId === 'star') {
      ctx.fillStyle = '#ffe36e';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.2;
      starPath(ctx, 0, -78, 5.5, 2.4);
      ctx.fill();
      ctx.stroke();
    } else if (p.skinId === 'gold') {
      ctx.fillStyle = '#ffd35a';
      ctx.strokeStyle = '#b9791a';
      ctx.lineWidth = 2.2;
      rr(ctx, -15, -60, 30, 4.5, 2.2);
      ctx.fill();
      ctx.stroke();
    } else if (p.skinId === 'berry') {
      ctx.fillStyle = '#ff4d62';
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2.2;
      circle(ctx, 0, -81, 4.5);
      ctx.fill();
      ctx.stroke();
    }

    // Руки.
    ctx.strokeStyle = COLORS.ink;
    ctx.lineCap = 'round';
    if (p.holding) {
      for (const side of [-1, 1] as const) {
        const shoulderX = side * 14;
        const handX = side * 6;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(shoulderX, -33);
        ctx.lineTo(handX, -87);
        ctx.stroke();
        ctx.strokeStyle = pal.body;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(shoulderX, -33);
        ctx.lineTo(handX, -87);
        ctx.stroke();
        ctx.fillStyle = pal.skin;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 3;
        circle(ctx, handX, -88, 5.2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      const swing = moving ? Math.sin(p.runPhase) * 8 : 0;
      const air = !p.onGround;
      for (const side of [-1, 1] as const) {
        const shoulderX = side * 14;
        const handX = air ? side * 23 : side * 20;
        const handY = air ? -40 : -25 + side * swing;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 9.5;
        ctx.beginPath();
        ctx.moveTo(shoulderX, -33);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        ctx.strokeStyle = pal.body;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(shoulderX, -33);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        ctx.fillStyle = pal.skin;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 2.8;
        circle(ctx, handX, handY, 4.6);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Значок игрока и кольцо хватки (не отражаются вместе с персонажем).
    const bx = p.x;
    const by = p.y - 109 + bob * 0.4;
    ctx.save();
    if (p.holding) {
      const grip = clamp(p.gripStrength, 0, 1);
      ctx.strokeStyle = 'rgba(52, 32, 63, 0.4)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = grip > 0.6 ? '#8ee36a' : grip > 0.35 ? '#ffc24d' : '#ff5d5d';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(bx, by, 16, -Math.PI / 2, -Math.PI / 2 + TAU * grip);
      ctx.stroke();
    }
    ctx.fillStyle = pal.badge;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.2;
    circle(ctx, bx, by, 10.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.index + 1), bx, by + 0.5);
    ctx.restore();
  }

  private drawFace(ctx: CanvasRenderingContext2D, mood: string, holding: boolean): void {
    const ink = COLORS.ink;
    const exL = -6.8;
    const exR = 6.8;
    const ey = -52;
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;

    if (mood === 'joy') {
      // Счастливые дуги-глаза.
      ctx.beginPath();
      ctx.arc(exL, ey + 2, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(exR, ey + 2, 4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = '#7c2a3c';
      ctx.beginPath();
      ctx.arc(0, -43, 6.8, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8fa8';
      ellipse(ctx, 0, -40, 3.6, 2);
      ctx.fill();
    } else if (mood === 'scared') {
      ctx.fillStyle = '#ffffff';
      circle(ctx, exL, ey, 4.7);
      ctx.fill();
      ctx.stroke();
      circle(ctx, exR, ey, 4.7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      circle(ctx, exL, ey + 0.8, 1.7);
      ctx.fill();
      circle(ctx, exR, ey + 0.8, 1.7);
      ctx.fill();
      // Брови.
      ctx.beginPath();
      ctx.moveTo(exL - 5, ey - 10);
      ctx.lineTo(exL + 3, ey - 7.5);
      ctx.moveTo(exR + 5, ey - 10);
      ctx.lineTo(exR - 3, ey - 7.5);
      ctx.stroke();
      // Открытый рот.
      ctx.fillStyle = '#7c2a3c';
      ellipse(ctx, 0, -42.5, 4, 5.2);
      ctx.fill();
      ctx.stroke();
      // Капелька пота.
      ctx.fillStyle = '#7fdcff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(21, -62);
      ctx.quadraticCurveTo(27, -53, 21, -51);
      ctx.quadraticCurveTo(15, -53, 21, -62);
      ctx.fill();
      ctx.stroke();
    } else if (mood === 'worried') {
      ctx.fillStyle = '#ffffff';
      ellipse(ctx, exL, ey, 4.2, 4.7);
      ctx.fill();
      ctx.stroke();
      ellipse(ctx, exR, ey, 4.2, 4.7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      circle(ctx, exL + 0.8, ey + 1, 2);
      ctx.fill();
      circle(ctx, exR + 0.8, ey + 1, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(exL - 5, ey - 8);
      ctx.lineTo(exL + 3, ey - 10);
      ctx.moveTo(exR + 5, ey - 8);
      ctx.lineTo(exR - 3, ey - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5.5, -43);
      ctx.quadraticCurveTo(-2.7, -46, 0, -43);
      ctx.quadraticCurveTo(2.7, -40, 5.5, -43);
      ctx.stroke();
      if (holding) {
        ctx.fillStyle = '#7fdcff';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-21, -63);
        ctx.quadraticCurveTo(-27, -54, -21, -52);
        ctx.quadraticCurveTo(-15, -54, -21, -63);
        ctx.fill();
        ctx.stroke();
      }
    } else if (mood === 'wink') {
      ctx.fillStyle = ink;
      ellipse(ctx, exL, ey, 2.7, 3.8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      circle(ctx, exL - 0.8, ey - 1.2, 1.1);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.moveTo(exR - 4.5, ey - 3.5);
      ctx.lineTo(exR + 4.5, ey);
      ctx.lineTo(exR - 4.5, ey + 3.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -44, 5.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (mood === 'dizzy') {
      ctx.lineWidth = 2.7;
      for (const ex of [exL, exR]) {
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, ey - 3.5);
        ctx.lineTo(ex + 3.5, ey + 3.5);
        ctx.moveTo(ex + 3.5, ey - 3.5);
        ctx.lineTo(ex - 3.5, ey + 3.5);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-5, -43);
      ctx.quadraticCurveTo(-2.5, -40, 0, -43);
      ctx.quadraticCurveTo(2.5, -46, 5, -43);
      ctx.stroke();
    } else {
      // Обычные или слегка счастливые глаза.
      ctx.fillStyle = ink;
      ellipse(ctx, exL, ey, 2.8, 4);
      ctx.fill();
      ellipse(ctx, exR, ey, 2.8, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      circle(ctx, exL - 0.8, ey - 1.3, 1.15);
      ctx.fill();
      circle(ctx, exR - 0.8, ey - 1.3, 1.15);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -45.5, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // ───────────────────────── Подсказки и реплики ─────────────────────────

  private drawHintPill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    keyLabel: string,
    text: string,
    accent: string,
  ): void {
    ctx.save();
    ctx.font = '800 13px "Trebuchet MS", "Segoe UI", sans-serif';
    const textW = ctx.measureText(text).width;
    ctx.font = '900 12px "Arial Black", "Trebuchet MS", sans-serif';
    const keyW = Math.max(22, ctx.measureText(keyLabel).width + 12);
    const w = keyW + textW + 24;
    const h = 26;
    ctx.fillStyle = 'rgba(52, 32, 63, 0.25)';
    rr(ctx, x - w / 2 + 2, y - h + 4, w, h, 13);
    ctx.fill();
    ctx.fillStyle = '#fff7e4';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    rr(ctx, x - w / 2, y - h, w, h, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    rr(ctx, x - w / 2 + 6, y - h + 5, keyW, h - 10, 6);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(keyLabel, x - w / 2 + 6 + keyW / 2, y - h / 2 + 1);

    ctx.fillStyle = COLORS.ink;
    ctx.font = '800 13px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(text, x - w / 2 + keyW + 14, y - h / 2 + 1);
    ctx.restore();
  }

  private drawHints(ctx: CanvasRenderingContext2D, game: Game, player: Player): void {
    if (game.state !== 'playing' || game.cargo.broken) return;
    if (player.bubbleTime > 0.05) return;
    const cargo = game.cargo;
    const c = cargo.center;
    const hook = game.level.hook;
    if (!hook) return;
    const accent = player.index === 0 ? '#2e9bd6' : '#f26b4e';
    const bob = Math.sin(game.worldTime * 3.4 + player.index * 1.7) * 1.6;

    // Небольшой вертикальный разнос, чтобы подсказки не накладывались,
    // когда игроки стоят рядом (например, на камне под крюком).
    let hintY = player.y - 140 - player.index * 28 + bob;
    const nearHook =
      Math.abs(player.x - hook.x) <= 150 &&
      Math.abs(player.y - 370) < 240 &&
      Math.abs(c.x - hook.x) <= 92 &&
      c.y >= hook.y + 30 &&
      c.y <= hook.y + 245;

    if (!cargo.hooked && nearHook) {
      this.drawHintPill(ctx, player.x, hintY, player.index === 0 ? 'E' : 'Пр. Shift', 'крюк', '#d89a2f');
      hintY -= 30;
    }

    if (!player.holding) {
      const side: -1 | 1 = player.x < c.x ? -1 : 1;
      const slotIndex = side === -1 ? 0 : 1;
      if (!cargo.ropes[slotIndex]) {
        const handle = cargo.handle(side);
        const hand = player.hand;
        const dist = Math.hypot(handle.x - hand.x, handle.y - hand.y);
        if (dist <= CARGO.grabReach) {
          this.drawHintPill(ctx, player.x, hintY, player.index === 0 ? 'S' : '↓', 'взяться', accent);
        }
      }
    }
  }

  private drawBubble(ctx: CanvasRenderingContext2D, game: Game, player: Player): void {
    if (player.bubbleTime <= 0 || !player.bubble) return;
    const k = clamp(player.bubbleTime / player.bubbleMax, 0, 1);
    const alpha = Math.min(1, k * 5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 15px "Trebuchet MS", "Segoe UI", sans-serif';
    const textW = ctx.measureText(player.bubble).width;
    const bw = Math.max(58, textW + 26);
    const bh = 31;
    const cam = game.cameraX;
    const bx = clamp(player.x, cam + bw / 2 + 10, cam + VIEW_W - bw / 2 - 10);
    const by = player.y - 132 - Math.sin((1 - k) * Math.PI) * 4;
    const tailX = clamp(player.x, bx - bw / 2 + 18, bx + bw / 2 - 18);

    const fill =
      player.bubbleKind === 'alert'
        ? '#ffe18a'
        : player.bubbleKind === 'joy'
          ? '#dff7c2'
          : player.bubbleKind === 'sad'
            ? '#ffd9df'
            : '#fffdf5';

    ctx.fillStyle = fill;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tailX - 8, by - 2);
    ctx.lineTo(player.x + 1, by + 10);
    ctx.lineTo(tailX + 8, by - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    rr(ctx, bx - bw / 2, by - bh, bw, bh, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(player.bubble, bx, by - bh / 2 + 1);
    ctx.restore();
  }

  // ───────────────────────── Экранные эффекты ─────────────────────────

  private drawScreenEffects(ctx: CanvasRenderingContext2D, game: Game): void {
    if (game.damageFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 64, 92, ${(game.damageFlash * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (game.cargo.integrity < 26 && game.state === 'playing' && !game.cargo.broken) {
      const pulse = 0.16 + Math.sin(game.worldTime * 6) * 0.05;
      const grad = ctx.createRadialGradient(
        VIEW_W / 2,
        VIEW_H / 2,
        VIEW_H * 0.38,
        VIEW_W / 2,
        VIEW_H / 2,
        VIEW_W * 0.62,
      );
      grad.addColorStop(0, 'rgba(255, 50, 80, 0)');
      grad.addColorStop(1, `rgba(255, 50, 80, ${Math.max(0, pulse).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // Лёгкая виньетка.
    const vignette = ctx.createRadialGradient(
      VIEW_W / 2,
      VIEW_H / 2,
      VIEW_H * 0.5,
      VIEW_W / 2,
      VIEW_H / 2,
      VIEW_W * 0.72,
    );
    vignette.addColorStop(0, 'rgba(35, 17, 45, 0)');
    vignette.addColorStop(1, 'rgba(35, 17, 45, 0.16)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
