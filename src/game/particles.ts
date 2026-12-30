import { COLORS } from './constants';

export type ParticleShape = 'circle' | 'rect' | 'star' | 'ring' | 'drop' | 'diamond';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: ParticleShape;
  gravity: number;
  drag: number;
  rot: number;
  vr: number;
  alpha: number;
  shrink: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

const MAX_PARTICLES = 700;
const MAX_TEXTS = 40;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** Частицы, конфетти, брызги и всплывающие надписи. Всё рисуется кодом. */
export class Particles {
  readonly items: Particle[] = [];
  readonly texts: FloatingText[] = [];

  clear(): void {
    this.items.length = 0;
    this.texts.length = 0;
  }

  spawn(opts: Partial<Particle> & Pick<Particle, 'x' | 'y'>): void {
    if (this.items.length >= MAX_PARTICLES) return;
    const maxLife = opts.maxLife ?? opts.life ?? 0.6;
    this.items.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      life: maxLife,
      maxLife,
      size: opts.size ?? 5,
      color: opts.color ?? '#ffffff',
      shape: opts.shape ?? 'circle',
      gravity: opts.gravity ?? 0,
      drag: opts.drag ?? 0.8,
      rot: opts.rot ?? 0,
      vr: opts.vr ?? 0,
      alpha: opts.alpha ?? 1,
      shrink: opts.shrink ?? true,
    });
  }

  floatText(
    x: number,
    y: number,
    text: string,
    color = '#fff7e4',
    size = 22,
    maxLife = 1.05,
  ): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({ x, y, vy: -48, life: maxLife, maxLife, text, color, size });
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy *= p.drag > 0 ? 1 - p.drag * 0.25 * dt : 1;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]!;
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 1 - 2.4 * dt;
    }
  }

  // ───────────────────────── Пресеты эффектов ─────────────────────────

  dust(x: number, y: number, direction = 0, amount = 5, color = '#fff1d2'): void {
    for (let i = 0; i < amount; i++) {
      this.spawn({
        x: x + rand(-8, 8),
        y: y - rand(0, 5),
        vx: direction * rand(30, 110) + rand(-45, 45),
        vy: rand(-70, -15),
        life: rand(0.28, 0.5),
        size: rand(4, 9),
        color,
        shape: 'circle',
        gravity: -25,
        drag: 2.4,
        alpha: 0.75,
      });
    }
  }

  crumbs(x: number, y: number, count = 8, force = 260, palette: readonly string[] = [COLORS.cakeSponge, COLORS.cakeLight, COLORS.cakeDark, COLORS.cherry, '#fff7e4']): void {
    for (let i = 0; i < count; i++) {
      const angle = rand(-Math.PI, 0.15 * Math.PI);
      const speed = rand(0.35, 1) * force;
      this.spawn({
        x: x + rand(-14, 14),
        y: y + rand(-8, 8),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: rand(0.45, 0.95),
        size: rand(4, 9),
        color: pick(palette),
        shape: Math.random() < 0.45 ? 'rect' : 'circle',
        gravity: 1300,
        drag: 0.5,
        rot: rand(0, Math.PI * 2),
        vr: rand(-10, 10),
      });
    }
  }

  sparks(x: number, y: number, count = 8, color = '#ffe36e'): void {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(80, 280);
      this.spawn({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: rand(0.25, 0.55),
        size: rand(3, 6),
        color,
        shape: Math.random() < 0.5 ? 'diamond' : 'circle',
        gravity: 420,
        drag: 1.2,
        rot: rand(0, Math.PI * 2),
        vr: rand(-12, 12),
      });
    }
  }

  stars(x: number, y: number, count = 6, color = '#ffe36e'): void {
    for (let i = 0; i < count; i++) {
      const angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const speed = rand(70, 210);
      this.spawn({
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.5, 0.95),
        size: rand(6, 11),
        color,
        shape: 'star',
        gravity: 240,
        drag: 1.2,
        rot: rand(0, Math.PI * 2),
        vr: rand(-6, 6),
      });
    }
  }

  ring(x: number, y: number, color = '#fff7e4', startSize = 10, endLife = 0.45): void {
    this.spawn({
      x,
      y,
      life: endLife,
      size: startSize,
      color,
      shape: 'ring',
      gravity: 0,
      drag: 0,
      vr: 4,
      shrink: false,
    });
  }

  jam(x: number, y: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + rand(-24, 24),
        y,
        vx: rand(-190, 190),
        vy: rand(-380, -90),
        life: rand(0.45, 0.9),
        size: rand(4, 9),
        color: pick(['#ff4f7b', '#ff7ba0', '#e83868', '#ffb0c4']),
        shape: 'drop',
        gravity: 1200,
        drag: 0.4,
        alpha: 0.95,
      });
    }
  }

  sweat(x: number, y: number, direction = 1): void {
    this.spawn({
      x,
      y,
      vx: direction * rand(35, 80),
      vy: rand(-80, -30),
      life: 0.45,
      size: 4.5,
      color: '#7fdcff',
      shape: 'drop',
      gravity: 350,
      drag: 0.8,
      alpha: 0.9,
    });
  }

  confetti(cameraX: number, count = 110): void {
    const palette = ['#ff5d6b', '#ffd35a', '#51c7d6', '#8dd35a', '#b17aff', '#ff9a4d', '#fff7e4'];
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: cameraX + rand(-80, 1360),
        y: rand(-140, -10),
        vx: rand(-80, 80),
        vy: rand(60, 240),
        life: rand(2.4, 4.2),
        size: rand(6, 12),
        color: pick(palette),
        shape: Math.random() < 0.7 ? 'rect' : 'circle',
        gravity: 150,
        drag: 1.4,
        rot: rand(0, Math.PI * 2),
        vr: rand(-9, 9),
      });
    }
  }

  // ───────────────────────── Отрисовка ─────────────────────────

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.items) {
      const k = p.life / p.maxLife;
      const fade = Math.min(1, k * 2.6);
      ctx.save();
      ctx.globalAlpha = p.alpha * fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'ring') {
        ctx.globalAlpha = p.alpha * k * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, p.size + (1 - k) * 46, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'rect') {
        const w = p.size * (p.shrink ? 0.4 + k * 0.6 : 1);
        ctx.fillRect(-w / 2, -w * 0.32, w, w * 0.64);
      } else if (p.shape === 'star') {
        const r = p.size * (p.shrink ? 0.45 + k * 0.65 : 1);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const radius = i % 2 === 0 ? r : r * 0.45;
          const a = (Math.PI / 5) * i - Math.PI / 2;
          const px = Math.cos(a) * radius;
          const py = Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'diamond') {
        const r = p.size * (p.shrink ? 0.35 + k * 0.75 : 1);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.7, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'drop') {
        const r = p.size * (p.shrink ? 0.4 + k * 0.75 : 1);
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.3);
        ctx.quadraticCurveTo(r, r * 0.2, 0, r);
        ctx.quadraticCurveTo(-r, r * 0.2, 0, -r * 1.3);
        ctx.fill();
      } else {
        const r = p.size * (p.shrink ? 0.35 + k * 0.75 : 1);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawTexts(ctx: CanvasRenderingContext2D): void {
    for (const t of this.texts) {
      const k = t.life / t.maxLife;
      const fade = Math.min(1, k * 2.4);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(t.x, t.y);
      ctx.font = `900 ${t.size}px "Arial Black", "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = COLORS.inkDeep;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }
}
