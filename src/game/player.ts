import { PLAYER } from './constants';
import type { Mood, PlayerInput, Slope, Solid } from './types';

export interface PlayerStepEvents {
  jumped: boolean;
  landed: number;
  dust: boolean;
  fell: boolean;
}

export interface PlayerPalette {
  body: string;
  bodyDark: string;
  apron: string;
  hat: string;
  skin: string;
  badge: string;
}

export const PLAYER_PALETTES: [PlayerPalette, PlayerPalette] = [
  {
    body: '#2e9bd6',
    bodyDark: '#1d74ae',
    apron: '#ffd35a',
    hat: '#fffaf0',
    skin: '#ffd2a8',
    badge: '#2e9bd6',
  },
  {
    body: '#f26b4e',
    bodyDark: '#cf4a36',
    apron: '#9b6bdb',
    hat: '#fff3d6',
    skin: '#f7bf8e',
    badge: '#f26b4e',
  },
];

export interface SkinDef {
  id: string;
  name: string;
  /** Сколько секретных звёзд нужно найти, чтобы открыть скин. */
  secrets: number;
  /** Одна строка-описание для меню. */
  hint: string;
  palettes: [PlayerPalette, PlayerPalette];
}

/** Скины поваров. Первый открыт всегда, остальные — за секретные звёзды. */
export const SKINS: readonly SkinDef[] = [
  {
    id: 'classic',
    name: 'Классика',
    secrets: 0,
    hint: 'Синий и рыжий поварята — как в начале.',
    palettes: PLAYER_PALETTES,
  },
  {
    id: 'gold',
    name: 'Золотой повар',
    secrets: 1,
    hint: 'Золотая глазурь и сливочный колпак.',
    palettes: [
      { body: '#e8a52a', bodyDark: '#b9791a', apron: '#fff3c4', hat: '#fff9e8', skin: '#ffd2a8', badge: '#e8a52a' },
      { body: '#e07b2a', bodyDark: '#b5581a', apron: '#ffe08a', hat: '#fff6e0', skin: '#f7bf8e', badge: '#e07b2a' },
    ],
  },
  {
    id: 'berry',
    name: 'Вишнёвый',
    secrets: 3,
    hint: 'Вишнёвый джем и сиреневая посыпка.',
    palettes: [
      { body: '#c9376e', bodyDark: '#962651', apron: '#ffc2d6', hat: '#fff0f5', skin: '#ffd2a8', badge: '#c9376e' },
      { body: '#8f4ec9', bodyDark: '#6a3599', apron: '#e6ccff', hat: '#f6efff', skin: '#f7bf8e', badge: '#8f4ec9' },
    ],
  },
  {
    id: 'star',
    name: 'Звёздный',
    secrets: 5,
    hint: 'Ночное небо и звёздная глазурь.',
    palettes: [
      { body: '#2f3f9e', bodyDark: '#1f2b70', apron: '#ffe36e', hat: '#eef2ff', skin: '#ffd2a8', badge: '#2f3f9e' },
      { body: '#444fa8', bodyDark: '#2c3480', apron: '#8fe3ff', hat: '#f2f5ff', skin: '#f7bf8e', badge: '#444fa8' },
    ],
  },
];

export function findSkin(id: string | null | undefined): SkinDef {
  return SKINS.find((skin) => skin.id === id) ?? SKINS[0]!;
}

/** Сколько скинов открыто при таком числе найденных секретных звёзд. */
export function unlockedSkins(secretStars: number): SkinDef[] {
  return SKINS.filter((skin) => secretStars >= skin.secrets);
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return value;
}

function overlaps(px: number, py: number, halfW: number, h: number, s: Solid): boolean {
  return px + halfW > s.x && px - halfW < s.x + s.w && py > s.y && py - h < s.y + s.h;
}

/** Один из двух поварят: платформерная физика, прыжок с coyote time и буфером. */
export class Player {
  readonly index: 0 | 1;
  readonly name: string;
  palette: PlayerPalette;
  skinId: string = 'classic';
  readonly w = PLAYER.width;
  readonly h = PLAYER.height;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  onGround = false;
  onSlope: Slope | null = null;
  facing: 1 | -1 = 1;

  holding = false;
  gripSlot: -1 | 0 | 1 = 0;
  gripStrength = 1;
  ropeLoad = 0;

  mood: Mood = 'idle';
  moodTimer = 0;
  bubble = '';
  bubbleTime = 0;
  bubbleMax = 1;
  bubbleKind: 'normal' | 'alert' | 'joy' | 'sad' = 'normal';

  animTime = 0;
  runPhase = 0;
  squash = 1;
  landBounce = 0;
  airTime = 0;
  dustTimer = 0;
  shadowY = 0;
  stepCooldown = 0;

  private coyote = 0;
  private jumpBuffer = 0;

  constructor(index: 0 | 1, name: string) {
    this.index = index;
    this.name = name;
    this.palette = PLAYER_PALETTES[index];
    this.setSkin('classic');
  }

  /** Применить скин: меняет только палитру, физика и имя остаются прежними. */
  setSkin(id: string): void {
    const skin = findSkin(id);
    this.skinId = skin.id;
    this.palette = skin.palettes[this.index];
  }

  get hand(): { x: number; y: number } {
    return { x: this.x, y: this.y - PLAYER.handHeight };
  }

  resetAt(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.onSlope = null;
    this.facing = 1;
    this.holding = false;
    this.gripSlot = 0;
    this.gripStrength = 1;
    this.ropeLoad = 0;
    this.mood = 'idle';
    this.moodTimer = 0;
    this.bubble = '';
    this.bubbleTime = 0;
    this.airTime = 0;
    this.squash = 1;
    this.landBounce = 0;
    this.dustTimer = 0;
    this.shadowY = y;
    this.stepCooldown = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
  }

  releaseGripState(): void {
    this.holding = false;
    this.gripSlot = 0;
    this.ropeLoad = 0;
  }

  say(text: string, kind: 'normal' | 'alert' | 'joy' | 'sad' = 'normal', time = 1.35): void {
    this.bubble = text;
    this.bubbleTime = time;
    this.bubbleMax = time;
    this.bubbleKind = kind;
  }

  setMood(mood: Mood, time = 1): void {
    this.mood = mood;
    this.moodTimer = Math.max(this.moodTimer, time);
  }

  update(
    dt: number,
    input: PlayerInput,
    solids: Solid[],
    slopes: Slope[],
    levelWidth: number,
  ): PlayerStepEvents {
    const events: PlayerStepEvents = { jumped: false, landed: 0, dust: false, fell: false };

    this.animTime += dt;
    this.moodTimer = Math.max(0, this.moodTimer - dt);
    this.bubbleTime = Math.max(0, this.bubbleTime - dt);
    this.stepCooldown = Math.max(0, this.stepCooldown - dt);
    this.landBounce = Math.max(0, this.landBounce - dt * 4.5);
    this.squash += (1 - this.squash) * Math.min(1, dt * 14);

    // ── Горизонтальный ввод ──────────────────────────────────────────
    const axis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const maxSpeed = PLAYER.speed * (this.holding ? 0.94 : 1);
    if (axis !== 0) {
      this.facing = axis > 0 ? 1 : -1;
      const accel = this.onGround ? PLAYER.groundAccel : PLAYER.airAccel;
      this.vx = approach(this.vx, axis * maxSpeed, accel * dt);
    } else {
      const friction = this.onGround ? PLAYER.groundFriction : PLAYER.airFriction;
      this.vx = approach(this.vx, 0, friction * dt);
    }

    // ── Прыжок: буфер нажатия + coyote time ─────────────────────────
    if (input.jumpPressed) this.jumpBuffer = PLAYER.jumpBuffer;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = Math.max(0, this.coyote - dt);

    const canJump = this.onGround || this.coyote > 0;
    if (this.jumpBuffer > 0 && canJump) {
      this.vy = -PLAYER.jumpSpeed;
      this.onGround = false;
      this.onSlope = null;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.squash = 1.16;
      events.jumped = true;
    }

    // Короткое нажатие — мягкий обрезанный прыжок.
    if (!input.jumpHeld && this.vy < -220) {
      this.vy += PLAYER.gravity * 1.45 * dt;
    }

    this.vy = Math.min(this.vy + PLAYER.gravity * dt, PLAYER.maxFall);

    const wasGrounded = this.onGround;
    const prevY = this.y;
    const prevVy = this.vy;
    const halfW = this.w / 2;
    this.onGround = false;
    this.onSlope = null;

    // ── Горизонтальное движение и столкновения со стенами ──────────
    const dx = this.vx * dt;
    this.x += dx;
    for (let pass = 0; pass < 2; pass++) {
      for (const s of solids) {
        if (!overlaps(this.x, this.y, halfW, this.h, s)) continue;

        // Маленький шаг вверх (до 10 px): помогает плавно сходить с наклонной
        // доски на платформу и не цепляться за двухпиксельные стыки.
        const feetBelowTop = this.y - s.y;
        if (dx !== 0 && feetBelowTop > 0 && feetBelowTop <= 10 && this.vy >= 0) {
          let blockedAbove = false;
          for (const other of solids) {
            if (other === s) continue;
            if (overlaps(this.x, s.y, halfW, this.h, other)) {
              blockedAbove = true;
              break;
            }
          }
          if (!blockedAbove) {
            this.y = s.y;
            this.vy = 0;
            continue;
          }
        }

        if (dx > 0) this.x = s.x - halfW;
        else if (dx < 0) this.x = s.x + s.w + halfW;
        else {
          const pushLeft = this.x + halfW - s.x;
          const pushRight = s.x + s.w - (this.x - halfW);
          this.x += pushLeft < pushRight ? -pushLeft : pushRight;
        }
        this.vx = 0;
      }
    }
    const minX = 18;
    const maxX = levelWidth - 18;
    if (this.x < minX) {
      this.x = minX;
      this.vx = Math.max(0, this.vx);
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx = Math.min(0, this.vx);
    }

    // ── Вертикальное движение и приземление ─────────────────────────
    this.y += this.vy * dt;
    let landedSpeed = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const s of solids) {
        if (!overlaps(this.x, this.y, halfW, this.h, s)) continue;
        if (this.vy >= 0) {
          this.y = s.y;
          landedSpeed = Math.max(landedSpeed, this.vy);
          this.vy = 0;
          this.onGround = true;
        } else {
          this.y = s.y + s.h + this.h;
          this.vy = 20;
        }
      }
    }

    // ── Наклонные доски ─────────────────────────────────────────────
    if (this.vy >= 0) {
      for (const slope of slopes) {
        if (this.x < slope.x1 - 2 || this.x > slope.x2 + 2) continue;
        const t = Math.max(0, Math.min(1, (this.x - slope.x1) / (slope.x2 - slope.x1)));
        const slopeY = slope.y1 + (slope.y2 - slope.y1) * t;
        const snapRange = wasGrounded ? 20 : 0;
        if (this.y >= slopeY - snapRange && prevY <= slopeY + 22) {
          this.y = slopeY;
          landedSpeed = Math.max(landedSpeed, Math.max(0, this.vy));
          this.vy = 0;
          this.onGround = true;
          this.onSlope = slope;
          break;
        }
      }
    }

    // ── События приземления / прыжка / пыли ────────────────────────
    if (this.onGround) {
      this.coyote = PLAYER.coyoteTime;
      this.airTime = 0;
      this.shadowY = this.y;
    } else {
      this.airTime += dt;
      if (wasGrounded && !events.jumped) this.coyote = PLAYER.coyoteTime;
    }

    if (!wasGrounded && this.onGround) {
      events.landed = Math.max(landedSpeed, prevVy);
      const power = Math.min(1, events.landed / 950);
      this.squash = 1 - 0.25 * (0.45 + power * 0.55);
      this.landBounce = 0.7 + power * 0.6;
      this.vx *= 0.88;
    }
    if (events.jumped) {
      this.landBounce = 0;
    }

    if (this.onGround && Math.abs(this.vx) > 160) {
      this.runPhase += dt * (7.5 + Math.abs(this.vx) * 0.022);
      this.dustTimer += dt;
      if (this.dustTimer > 0.17) {
        this.dustTimer = 0;
        events.dust = true;
      }
    } else {
      this.dustTimer = Math.min(this.dustTimer, 0.12);
    }

    if (this.y > PLAYER.pitY) events.fell = true;

    return events;
  }
}
