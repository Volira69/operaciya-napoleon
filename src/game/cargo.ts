import { CARGO } from './constants';
import type { Player } from './player';
import type { Slope, Solid } from './types';

export interface CargoEndpoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  impactCooldown: number;
}

export interface CargoHooks {
  onImpact(speed: number, x: number, y: number): void;
  onTilt(amount: number, x: number, y: number): void;
  onYank(playerIndex: number, stretch: number): void;
  onHookAttached(): void;
  onHookDetached(): void;
}

type Contact = { nx: number; ny: number; x: number; y: number; kind: 'solid' | 'slope' };

const ITERATIONS = 5;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Торт «Наполеон» как лёгкое твёрдое тело из двух точек (края подноса),
 * связанных жёстким стержнем. К каждой точке можно привязать верёвку игрока.
 * Опора решается методом проекций (Position Based Dynamics):
 * верёвки → крюк → стержень → столкновения, несколько итераций за шаг.
 * Так торт естественно болтается, натягивает верёвки, застревает на ступеньках,
 * наклоняется на плите и разбивается от ударов.
 */
export class Cargo {
  readonly endpoints: [CargoEndpoint, CargoEndpoint] = [
    { x: 0, y: 0, vx: 0, vy: 0, onGround: true, impactCooldown: 0 },
    { x: 0, y: 0, vx: 0, vy: 0, onGround: true, impactCooldown: 0 },
  ];

  /** ropes[0] — левый край подноса, ropes[1] — правый. */
  readonly ropes: [Player | null, Player | null] = [null, null];
  readonly lastStretch: [number, number] = [0, 0];
  readonly lastLoad: [number, number] = [0, 0];

  integrity: number = CARGO.maxIntegrity;
  broken = false;
  hooked = false;
  hookX = 0;
  hookY = 0;
  hookLength = CARGO.hookRope;

  angle = 0;
  angularVel = 0;
  shake = 0;
  hitFlash = 0;
  breakTime = 0;
  tiltDamageTimer = 0;

  private yankCooldown = 0;
  private prevAngle = 0;
  private readonly hooks: CargoHooks;

  constructor(hooks: CargoHooks) {
    this.hooks = hooks;
  }

  get left(): CargoEndpoint {
    return this.endpoints[0];
  }

  get right(): CargoEndpoint {
    return this.endpoints[1];
  }

  get center(): { x: number; y: number } {
    return {
      x: (this.endpoints[0].x + this.endpoints[1].x) / 2,
      y: (this.endpoints[0].y + this.endpoints[1].y) / 2,
    };
  }

  get onGround(): boolean {
    return this.endpoints[0].onGround || this.endpoints[1].onGround;
  }

  get heldByBoth(): boolean {
    return this.ropes[0] != null && this.ropes[1] != null;
  }

  get heldCount(): number {
    return (this.ropes[0] ? 1 : 0) + (this.ropes[1] ? 1 : 0);
  }

  handle(slot: -1 | 1): CargoEndpoint {
    return slot === -1 ? this.endpoints[0] : this.endpoints[1];
  }

  reset(cx: number, cy: number, integrity: number = CARGO.maxIntegrity): void {
    const half = CARGO.rod / 2;
    for (let i = 0; i < 2; i++) {
      const ep = this.endpoints[i]!;
      ep.x = cx + (i === 0 ? -half : half);
      ep.y = cy;
      ep.vx = 0;
      ep.vy = 0;
      ep.onGround = true;
      ep.impactCooldown = 0;
    }
    this.ropes[0] = null;
    this.ropes[1] = null;
    this.lastStretch[0] = 0;
    this.lastStretch[1] = 0;
    this.lastLoad[0] = 0;
    this.lastLoad[1] = 0;
    this.integrity = clamp(integrity, 0, CARGO.maxIntegrity);
    this.broken = false;
    this.hooked = false;
    this.angle = 0;
    this.prevAngle = 0;
    this.angularVel = 0;
    this.shake = 0;
    this.hitFlash = 0;
    this.breakTime = 0;
    this.tiltDamageTimer = 0;
    this.yankCooldown = 0;
  }

  attachRope(slot: -1 | 1, player: Player): void {
    const idx = slot === -1 ? 0 : 1;
    this.ropes[idx] = player;
    this.lastStretch[idx] = 0;
    this.lastLoad[idx] = 0;
    player.holding = true;
    player.gripSlot = slot;
    player.gripStrength = 1;
    player.ropeLoad = 0;
  }

  detachRope(slot: -1 | 1): Player | null {
    const idx = slot === -1 ? 0 : 1;
    const player = this.ropes[idx];
    this.ropes[idx] = null;
    this.lastStretch[idx] = 0;
    this.lastLoad[idx] = 0;
    if (player) {
      player.releaseGripState();
    }
    return player;
  }

  attachHook(x: number, y: number, length = CARGO.hookRope): void {
    if (this.hooked) return;
    this.hookX = x;
    this.hookY = y;
    this.hookLength = length;
    this.hooked = true;
    this.hooks.onHookAttached();
  }

  detachHook(silent = false): void {
    if (!this.hooked) return;
    this.hooked = false;
    if (!silent) this.hooks.onHookDetached();
  }

  breakApart(): void {
    this.broken = true;
    this.breakTime = 0;
    this.shake = 1;
    this.hooked = false;
    this.ropes[0] = null;
    this.ropes[1] = null;
    this.lastStretch[0] = 0;
    this.lastStretch[1] = 0;
    this.lastLoad[0] = 0;
    this.lastLoad[1] = 0;
  }

  /** Применить урон и вернуть остаток целостности. */
  applyDamage(amount: number): number {
    if (this.broken) return 0;
    this.integrity = Math.max(0, this.integrity - amount);
    this.shake = Math.min(1, this.shake + 0.12 + amount * 0.05);
    this.hitFlash = Math.min(1, this.hitFlash + 0.35 + amount * 0.04);
    return this.integrity;
  }

  update(dt: number, solids: Solid[], slopes: Slope[]): void {
    this.shake = Math.max(0, this.shake - dt * 1.75);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3.8);

    if (this.broken) {
      this.breakTime += dt;
      return;
    }

    this.prevAngle = this.angle;
    this.yankCooldown = Math.max(0, this.yankCooldown - dt);
    for (const ep of this.endpoints) {
      ep.impactCooldown = Math.max(0, ep.impactCooldown - dt);
      ep.onGround = false;
    }

    // Свободный полёт: гравитация и интегрирование.
    for (const ep of this.endpoints) {
      ep.vy = Math.min(ep.vy + CARGO.gravity * dt, CARGO.maxSpeed);
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
    }

    this.lastStretch[0] = 0;
    this.lastStretch[1] = 0;
    this.lastLoad[0] = 0;
    this.lastLoad[1] = 0;

    for (let iter = 0; iter < ITERATIONS; iter++) {
      // 1. Верёвки игроков.
      for (let i = 0; i < 2; i++) {
        const player = this.ropes[i];
        if (!player) continue;
        const ep = this.endpoints[i]!;
        const hand = player.hand;
        const dx = ep.x - hand.x;
        const dy = ep.y - hand.y;
        const dist = Math.hypot(dx, dy);
        if (dist > CARGO.rope && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const stretch = dist - CARGO.rope;

          // Нагрузку считаем на каждой итерации: верёвка может натянуться не сразу,
          // а после того, как сработают стержень и вторая верёвка.
          const playerRadial = player.vx * nx + player.vy * ny;
          const epRadial = ep.vx * nx + ep.vy * ny;
          // Натяжение растёт, когда рука уходит от края подноса быстрее, чем край успевает за ней.
          const pullAway = Math.max(0, epRadial - playerRadial);
          // Если один прыгает или падает, а второй остаётся на месте, связка
          // получает резкий перекос. Синхронный прыжок обоих перекоса не создаёт.
          const other = this.ropes[1 - i];
          const otherVy = other && other.holding ? other.vy : 0;
          const jumpStress = clamp((Math.abs(player.vy - otherVy) - 240) / 480, 0, 1) * 0.85;
          const load =
            clamp((stretch - 5) / 20, 0, 1) * 0.62 +
            clamp((pullAway - 130) / 420, 0, 1) * 0.78 +
            jumpStress;
          this.lastStretch[i] = Math.max(this.lastStretch[i], stretch);
          this.lastLoad[i] = Math.max(this.lastLoad[i], clamp(load, 0, 1));

          ep.x -= nx * stretch;
          ep.y -= ny * stretch;

          // Гасим только радиальную скорость: касательная сохраняет маятник.
          const corr = playerRadial - epRadial;
          ep.vx += nx * corr;
          ep.vy += ny * corr;
        }

        // Верёвка не может поднять край подноса выше руки: она тянет только вниз
        // или в сторону. Без этого проекция иногда «выстреливает» торт вверх.
        const minY = hand.y + 3;
        if (ep.y < minY) {
          ep.y = minY;
          if (ep.vy < 0) ep.vy = 0;
        }
      }

      // 2. Крюк: торт висит на тросе, может свободно раскачиваться.
      if (this.hooked) {
        const midX = (this.endpoints[0].x + this.endpoints[1].x) / 2;
        const midY = (this.endpoints[0].y + this.endpoints[1].y) / 2;
        const dx = midX - this.hookX;
        const dy = midY - this.hookY;
        const dist = Math.hypot(dx, dy);
        if (dist > this.hookLength && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const over = dist - this.hookLength;
          for (const ep of this.endpoints) {
            ep.x -= nx * over;
            ep.y -= ny * over;
            const radial = ep.vx * nx + ep.vy * ny;
            if (radial > 0) {
              ep.vx -= nx * radial;
              ep.vy -= ny * radial;
            }
          }
        }
      }

      // 3. Жёсткий стержень между краями подноса.
      {
        const a = this.endpoints[0];
        const b = this.endpoints[1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const diff = (dist - CARGO.rod) / dist;
          const half = diff * 0.5;
          a.x += dx * half;
          a.y += dy * half;
          b.x -= dx * half;
          b.y -= dy * half;

          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          const impulse = rel * 0.5;
          a.vx += nx * impulse;
          a.vy += ny * impulse;
          b.vx -= nx * impulse;
          b.vy -= ny * impulse;
        }
      }

      // 4. Столкновения каждой точки с платформами, досками и наклонными поверхностями.
      for (let i = 0; i < 2; i++) {
        const ep = this.endpoints[i]!;
        const contact = this.collideEndpoint(ep, solids, slopes, iter === 0);
        if (contact) {
          if (contact.ny < -0.45) ep.onGround = true;
          this.resolveContact(ep, contact, dt);
        }
      }
    }

    // Трение при контакте с опорой (чтобы торт не скользил вечно).
    for (const ep of this.endpoints) {
      if (ep.onGround) {
        ep.vx *= Math.max(0, 1 - 2.4 * dt);
        if (Math.abs(ep.vy) < 16) ep.vy = 0;
      }
    }

    // Угол наклона и скорость вращения.
    this.angle = Math.atan2(this.right.y - this.left.y, this.right.x - this.left.x);
    this.angularVel = (this.angle - this.prevAngle) / dt;

    // Тряска и наклон уменьшают целостность.
    const tilt = normalizeAngle(this.angle);
    const absTilt = Math.abs(tilt);
    if (absTilt > 0.58) {
      this.tiltDamageTimer += dt;
      if (this.tiltDamageTimer >= 0.4) {
        this.tiltDamageTimer = 0;
        const amount = Math.min(
          3.2,
          (absTilt - 0.52) * 5.5 + Math.min(2.2, Math.abs(this.angularVel) * 0.35),
        );
        if (amount > 0.15) {
          const c = this.center;
          this.hooks.onTilt(amount, c.x, c.y);
        }
      }
    } else {
      this.tiltDamageTimer = Math.max(0, this.tiltDamageTimer - dt * 0.55);
    }

    // Резкий рывок верёвки (например, один игрок прыгнул, пока второй стоит).
    if (this.yankCooldown <= 0) {
      let maxStretch = 0;
      let who = -1;
      for (let i = 0; i < 2; i++) {
        if (this.ropes[i] && this.lastStretch[i] > maxStretch) {
          maxStretch = this.lastStretch[i];
          who = i;
        }
      }
      if (who >= 0 && maxStretch > 22) {
        this.yankCooldown = 0.26;
        this.hooks.onYank(who, maxStretch);
      }
    }
  }

  private collideEndpoint(
    ep: CargoEndpoint,
    solids: Solid[],
    slopes: Slope[],
    allowDamage: boolean,
  ): Contact | null {
    let best: Contact | null = null;
    const r = CARGO.radius;

    for (const s of solids) {
      const cx = clamp(ep.x, s.x, s.x + s.w);
      const cy = clamp(ep.y, s.y, s.y + s.h);
      let dx = ep.x - cx;
      let dy = ep.y - cy;
      let dist = Math.hypot(dx, dy);
      if (dist >= r) continue;

      let nx: number;
      let ny: number;
      let pen: number;
      if (dist > 0.0001) {
        nx = dx / dist;
        ny = dy / dist;
        pen = r - dist;
      } else {
        // Центр внутри прямоугольника — выталкиваем через ближайшую грань.
        const dLeft = ep.x - s.x;
        const dRight = s.x + s.w - ep.x;
        const dTop = ep.y - s.y;
        const dBottom = s.y + s.h - ep.y;
        const min = Math.min(dLeft, dRight, dTop, dBottom);
        if (min === dTop) {
          nx = 0;
          ny = -1;
          pen = r + dTop;
        } else if (min === dBottom) {
          nx = 0;
          ny = 1;
          pen = r + dBottom;
        } else if (min === dLeft) {
          nx = -1;
          ny = 0;
          pen = r + dLeft;
        } else {
          nx = 1;
          ny = 0;
          pen = r + dRight;
        }
      }

      if (allowDamage) this.reportImpact(ep, nx, ny, ep.x - nx * r, ep.y - ny * r);
      ep.x += nx * pen;
      ep.y += ny * pen;
      // Убираем скорость внутрь поверхности.
      const vn = ep.vx * nx + ep.vy * ny;
      if (vn < 0) {
        ep.vx -= nx * vn;
        ep.vy -= ny * vn;
      }
      best = { nx, ny, x: ep.x - nx * r, y: ep.y - ny * r, kind: 'solid' };
    }

    for (const sl of slopes) {
      const sx = sl.x2 - sl.x1;
      const sy = sl.y2 - sl.y1;
      const len2 = sx * sx + sy * sy;
      const t = clamp(((ep.x - sl.x1) * sx + (ep.y - sl.y1) * sy) / len2, 0, 1);
      const px = sl.x1 + sx * t;
      const py = sl.y1 + sy * t;
      const dx = ep.x - px;
      const dy = ep.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist >= r) continue;

      let nx: number;
      let ny: number;
      if (dist > 0.0001) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        // Нормаль вверх от наклонной доски.
        const len = Math.sqrt(len2);
        nx = sy / len;
        ny = -sx / len;
      }
      const pen = r - dist;
      if (allowDamage) this.reportImpact(ep, nx, ny, px, py);
      ep.x += nx * pen;
      ep.y += ny * pen;
      const vn = ep.vx * nx + ep.vy * ny;
      if (vn < 0) {
        ep.vx -= nx * vn;
        ep.vy -= ny * vn;
      }
      best = { nx, ny, x: px, y: py, kind: 'slope' };
    }

    return best;
  }

  private reportImpact(ep: CargoEndpoint, nx: number, ny: number, x: number, y: number): void {
    const vn = ep.vx * nx + ep.vy * ny; // отрицательная при движении в поверхность
    const impactSpeed = -vn;
    const threshold = 260;
    if (impactSpeed > threshold && ep.impactCooldown <= 0) {
      ep.impactCooldown = 0.17;
      this.hooks.onImpact(impactSpeed, x, y);
    }
  }

  private resolveContact(_ep: CargoEndpoint, _contact: Contact, _dt: number): void {
    // Контакт уже разрешён в collideEndpoint; метод оставлен для расширения
    // (например, разные звуки/эффекты для разных типов поверхностей).
  }
}
