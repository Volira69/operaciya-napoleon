import { AudioEngine } from './audio';
import { Cargo } from './cargo';
import { CARGO, INTEGRITY_NOTES, PLAYER, VIEW_W } from './constants';
import { createLevels } from './level';
import { Particles } from './particles';
import { starsForIntegrity } from './progress';
import { Player } from './player';
import type {
  CargoSnapshot,
  CheckpointDef,
  Controls,
  GameState,
  HudSnapshot,
  LevelData,
  Mood,
  MoverDef,
  PlayerSnapshot,
  PressurePlateDef,
  Solid,
} from './types';
import type { NetPlayerState, NetSnapshot } from './net';

type DamageReason = 'impact' | 'tilt' | 'yank' | 'pit' | 'spikes' | 'fall' | 'other';

interface DamageOptions {
  x?: number;
  y?: number;
  quiet?: boolean;
  float?: string;
}

export interface DebugPlaceOptions {
  p1?: [number, number];
  p2?: [number, number];
  cargo?: [number, number];
  integrity?: number;
}

const FAIL_REASONS: Record<string, string> = {
  impact: 'Торт не пережил встречу с полом или стеной.',
  tilt: 'Торт слишком сильно накренился и соскользнул.',
  yank: 'Резкий рывок — и торт выскользнул из рук.',
  pit: 'Торт искупался в джеме и развалился.',
  spikes: 'Карамельные шипы оказались крепче «Наполеона».',
  fall: 'Торт упал с высоты. Так с тортами нельзя.',
  other: '«Наполеон» не пережил этот рейс.',
};

const GRAB_WORDS = ['Держу!', 'Взял!', 'Есть!', 'Поймал!'];
const RELEASE_WORDS = ['Отпустил!', 'Фух!', 'Свободен!'];
const YANK_WORDS = ['Дёрг!', 'Ой-ой!', 'Куда?!', 'Тише!'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const NET_MOODS: readonly Mood[] = ['idle', 'happy', 'worried', 'scared', 'dizzy', 'joy', 'wink'];
const NET_BUBBLE_KINDS: readonly NetPlayerState['bubbleKind'][] = ['normal', 'alert', 'joy', 'sad'];

function packPlayer(player: Player): NetPlayerState {
  return {
    x: player.x,
    y: player.y,
    vx: player.vx,
    vy: player.vy,
    onGround: player.onGround,
    facing: player.facing,
    holding: player.holding,
    gripSlot: player.gripSlot,
    gripStrength: player.gripStrength,
    ropeLoad: player.ropeLoad,
    mood: player.mood,
    moodTimer: player.moodTimer,
    bubble: player.bubble,
    bubbleTime: player.bubbleTime,
    bubbleKind: player.bubbleKind,
  };
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/**
 * Ядро игры: состояние, кооп-механики и правила. Не зависит от DOM и Canvas,
 * поэтому уровень и правила легко расширять и тестировать.
 */
export class Game {
  readonly levels: LevelData[] = createLevels();
  levelIndex = 0;
  readonly players: [Player, Player];
  readonly cargo: Cargo;
  readonly particles = new Particles();
  readonly audio = new AudioEngine();

  state: GameState = 'menu';
  time = 0;
  worldTime = 0;
  cameraX = 0;
  cameraShake = 0;
  damageFlash = 0;
  checkpointIndex = 0;

  toastText = '';
  toastTime = 0;
  failReason = FAIL_REASONS.other!;

  readonly gate = { open: 0, target: 0 };
  readonly plateState: Array<{ pressed: boolean; amount: number }> = [
    { pressed: false, amount: 0 },
    { pressed: false, amount: 0 },
  ];

  /** Время анимации платформ, лифтов и исчезающих блоков. */
  moverTime = 0;
  /** Текущие позиции движущихся платформ (порядок совпадает с level.movers). */
  readonly movers: Array<{ x: number; y: number; dx: number; dy: number; def: MoverDef }> = [];
  /** Твёрдость каждого solid уровня: false — исчезающий блок сейчас пропал. */
  blinkOn: boolean[] = [];
  /** Собраны ли секретные звёзды (порядок совпадает с level.secrets). */
  secretCollected: boolean[] = [];
  private gateLatched = false;
  private activeSolids: Solid[] = [];
  private wasAnyPlate = false;
  private gateSoundCooldown = 0;
  private spikeTick = 0;
  private bandLevel = 0;
  private damageLog: Array<{ t: number; amount: number; reason: DamageReason }> = [];
  private readonly sweatTimers = [0, 0];
  private readonly spikeSparkTimers = [0, 0];

  // ── Онлайн-вид гостя: последний снимок хоста и плавная интерполяция ──
  private netSnap: NetSnapshot | null = null;
  private netElapsed = 0;
  private netInterval = 1 / 12;
  private netLastAt = 0;
  private netFrom = {
    p1x: 0,
    p1y: 0,
    p2x: 0,
    p2y: 0,
    lx: 0,
    ly: 0,
    rx: 0,
    ry: 0,
    angle: 0,
    gate: 0,
    cameraX: 0,
    plate0: 0,
    plate1: 0,
  };

  constructor() {
    this.players = [new Player(0, 'Бублик'), new Player(1, 'Плюшка')];
    this.cargo = new Cargo({
      onImpact: (speed, x, y) => this.handleCargoImpact(speed, x, y),
      onTilt: (amount, x, y) => this.handleCargoTilt(amount, x, y),
      onYank: (playerIndex, stretch) => this.handleYank(playerIndex, stretch),
      onHookAttached: () => this.handleHookAttached(),
      onHookDetached: () => this.handleHookDetached(),
    });
    this.resetRun();
    this.state = 'menu';
  }

  get level(): LevelData {
    return this.levels[this.levelIndex] ?? this.levels[0]!;
  }

  hasNextLevel(): boolean {
    return this.levelIndex + 1 < this.levels.length;
  }

  /** Звёзды за текущий забег: 3 — почти целый торт, 2 — помят, 1 — донесли как смогли. */
  getWinStars(): number {
    return starsForIntegrity(this.cargo.integrity);
  }

  // ───────────────────────── Управление жизненным циклом ─────────────────────────

  /** Запуск кампании с первого уровня. */
  start(): void {
    this.startLevel(0);
  }

  /** Запуск выбранного уровня (номер с нуля). */
  startLevel(index: number): void {
    const safe = Math.max(0, Math.min(this.levels.length - 1, Math.floor(index)));
    if (!Number.isFinite(safe)) return;
    this.levelIndex = safe;
    this.resetRun();
    this.state = 'playing';
    this.audio.unlock();
    this.audio.start();
    this.audio.setMusicActive(true);
    this.showToast(`Уровень ${safe + 1}: ${this.level.name}. Донесите торт до финиша!`, 2.8);
  }

  /** Возврат в меню без запуска уровня (например, при открытии карты). */
  showMenu(): void {
    this.resetRun();
    this.state = 'menu';
    this.audio.setMusicActive(false);
  }

  restart(): void {
    const wasMenu = this.state === 'menu';
    this.resetRun();
    this.state = 'playing';
    this.audio.unlock();
    if (!wasMenu) this.audio.uiClick();
    this.audio.setMusicActive(true);
    this.showToast(
      wasMenu
        ? `Уровень ${this.levelIndex + 1}: ${this.level.name}. Донесите торт до финиша!`
        : 'Новая попытка!',
      wasMenu ? 2.8 : 1.8,
    );
  }

  toggleSound(): boolean {
    const on = this.audio.toggle();
    if (on) this.audio.uiClick();
    return on;
  }

  private resetRun(): void {
    this.time = 0;
    this.checkpointIndex = 0;
    this.cameraX = 0;
    this.cameraShake = 0;
    this.damageFlash = 0;
    this.toastText = '';
    this.toastTime = 0;
    this.failReason = FAIL_REASONS.other!;
    this.gate.open = 0;
    this.gate.target = 0;
    this.wasAnyPlate = false;
    this.gateSoundCooldown = 0;
    this.spikeTick = 0;
    this.bandLevel = 0;
    this.damageLog = [];
    this.sweatTimers[0] = 0;
    this.sweatTimers[1] = 0;
    this.spikeSparkTimers[0] = 0;
    this.spikeSparkTimers[1] = 0;
    for (const plate of this.plateState) {
      plate.pressed = false;
      plate.amount = 0;
    }
    this.particles.clear();

    this.moverTime = 0;
    this.gateLatched = false;
    this.movers.length = 0;
    for (const def of this.level.movers ?? []) this.movers.push({ x: def.x, y: def.y, dx: 0, dy: 0, def });
    this.secretCollected = (this.level.secrets ?? []).map(() => false);
    this.updateMovers(0);

    const sp = this.level.spawn;
    this.players[0].resetAt(sp.p1[0], sp.p1[1]);
    this.players[1].resetAt(sp.p2[0], sp.p2[1]);
    this.cargo.reset(sp.cargo[0], sp.cargo[1], CARGO.maxIntegrity);
    this.activeSolids = [...this.level.solids];
    this.updateCamera(1 / 60, true);
  }

  private showToast(text: string, seconds = 2.2): void {
    this.toastText = text;
    this.toastTime = seconds;
  }

  // ───────────────────────── Главный шаг симуляции ─────────────────────────

  update(dt: number, controls: Controls): void {
    this.worldTime += dt;
    this.toastTime = Math.max(0, this.toastTime - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);

    if (this.state !== 'playing') {
      if (this.cargo.broken) this.cargo.breakTime += dt;
      this.particles.update(dt);
      return;
    }

    this.time += dt;
    this.gateSoundCooldown = Math.max(0, this.gateSoundCooldown - dt);
    this.updateMovers(dt);
    this.carryOnMovers();
    this.updatePlatesAndGate(dt);
    this.updateCamera(dt, false);

    for (let i = 0; i < 2; i++) {
      this.sweatTimers[i] = Math.max(0, this.sweatTimers[i]! - dt);
      this.spikeSparkTimers[i] = Math.max(0, this.spikeSparkTimers[i]! - dt);
    }

    // 1. Захват верёвок и крюк — по нажатию, до шага физики.
    for (let i = 0; i < 2; i++) {
      const input = i === 0 ? controls.p1 : controls.p2;
      if (input.grabPressed) this.toggleGrab(i);
      if (input.hookPressed) this.tryHook(i);
    }

    // 2. Игроки.
    for (let i = 0; i < 2; i++) {
      const player = this.players[i]!;
      const input = i === 0 ? controls.p1 : controls.p2;
      const events = player.update(dt, input, this.activeSolids, this.level.slopes, this.level.width);
      this.applyWind(player, dt);

      if (events.jumped) {
        this.audio.jump(player.index === 1);
        this.particles.dust(player.x, player.y, 0, 4, '#fff1d2');
        player.setMood('happy', 0.35);
      }
      if (events.landed > 0) {
        const power = clamp(events.landed / 950, 0.1, 1);
        this.audio.land(power);
        this.particles.dust(player.x, player.y, 0, 5 + Math.round(power * 4), '#fff1d2');
        this.cameraShake = Math.min(1, this.cameraShake + power * 0.12);
      }
      if (events.dust) {
        this.particles.dust(player.x - player.facing * 7, player.y, -player.facing, 2, '#fff0d0');
      }
      if (events.fell) {
        this.respawnPlayerAfterFall(i);
      }
    }

    this.separatePlayers();
    this.limitHoldingSpan();

    // 3. Груз: верёвки, крюк, ветер, столкновения, урон.
    this.applyWindToCargo(dt);
    this.cargo.update(dt, this.activeSolids, this.level.slopes);
    if (this.state !== 'playing') {
      this.finishFrame(dt);
      return;
    }

    this.updateGrip(dt);
    if (this.state !== 'playing') {
      this.finishFrame(dt);
      return;
    }

    this.checkCargoPit();
    if (this.state !== 'playing') {
      this.finishFrame(dt);
      return;
    }

    this.checkHazards(dt);
    if (this.state !== 'playing') {
      this.finishFrame(dt);
      return;
    }

    this.updateSecrets();

    this.maybeAdvanceCheckpoint();

    // 4. Финиш.
    const finish = this.level.finish;
    const c = this.cargo.center;
    if (
      c.x >= finish.triggerX &&
      this.players[0].x >= finish.minPlayerX &&
      this.players[1].x >= finish.minPlayerX
    ) {
      this.win();
      this.finishFrame(dt);
      return;
    }

    this.finishFrame(dt);
  }

  private finishFrame(dt: number): void {
    this.particles.update(dt);
  }

  // ───────────────────────── Плиты и ворота ─────────────────────────

  private isPlatePressed(plate: PressurePlateDef): boolean {
    const groundY = this.level.plateGroundY;
    for (const p of this.players) {
      if (p.onGround && Math.abs(p.y - groundY) < 5 && Math.abs(p.x - plate.x) <= plate.w / 2 + 2) {
        return true;
      }
    }
    const center = this.cargo.center;
    if (
      !this.cargo.broken &&
      !this.cargo.hooked &&
      this.cargo.onGround &&
      Math.abs(center.x - plate.x) <= plate.w / 2 + 10 &&
      Math.abs(center.y - (groundY - CARGO.radius)) <= 11 &&
      Math.abs(this.cargo.angle) < 0.6
    ) {
      return true;
    }
    return false;
  }

  private updatePlatesAndGate(dt: number): void {
    let anyPressed = false;
    for (let i = 0; i < this.level.plates.length; i++) {
      const plate = this.level.plates[i]!;
      const pressed = this.isPlatePressed(plate);
      const state = this.plateState[i]!;
      state.pressed = pressed;
      state.amount = approach(state.amount, pressed ? 1 : 0, dt * 14);
      anyPressed = anyPressed || pressed;
      if (pressed) {
        this.particles.spawn({
          x: plate.x + (Math.random() - 0.5) * plate.w * 0.7,
          y: this.level.plateGroundY - 10,
          vx: (Math.random() - 0.5) * 60,
          vy: -30 - Math.random() * 40,
          life: 0.3 + Math.random() * 0.25,
          size: 3 + Math.random() * 3,
          color: '#ffe36e',
          shape: 'star',
          gravity: 100,
          drag: 1.5,
          vr: 4,
        });
      }
    }

    if (anyPressed !== this.wasAnyPlate) {
      this.wasAnyPlate = anyPressed;
      if (this.gateSoundCooldown <= 0) {
        this.gateSoundCooldown = 0.2;
        this.audio.gate(anyPressed);
      }
      if (anyPressed) {
        for (let i = 0; i < this.level.plates.length; i++) {
          if (this.plateState[i]!.pressed) {
            const plate = this.level.plates[i]!;
            this.particles.ring(plate.x, this.level.plateGroundY - 10, '#ffe36e', 12, 0.42);
            this.particles.floatText(plate.x, this.level.plateGroundY - 66, 'Клац!', '#ffe36e', 18, 0.7);
            break;
          }
        }
      }
    }

    const needAll = this.level.gate.mode === 'both';
    const allPressed = this.level.plates.length > 0 && this.plateState.every((p) => p.pressed);
    const request = needAll ? allPressed : anyPressed;
    if (request && this.level.gate.latch) this.gateLatched = true;
    const open = request || (this.level.gate.latch && this.gateLatched);
    this.gate.target = open ? 1 : 0;
    this.gate.open = approach(this.gate.open, this.gate.target, dt * 3.1);
    this.refreshActiveSolids();
  }

  /** Пересобрать твёрдые тела: без пропавших блоков, с платформами, лифтами и закрытыми воротами. */
  private refreshActiveSolids(): void {
    const solids: Solid[] = [];
    for (let i = 0; i < this.level.solids.length; i++) {
      const s = this.level.solids[i]!;
      if (s.blink && !this.blinkOn[i]) continue;
      solids.push(s);
    }
    for (const m of this.movers) {
      solids.push({ x: m.x, y: m.y, w: m.def.w, h: m.def.h, kind: m.def.kind === 'lift' ? 'stone' : 'plank', id: m.def.id });
    }
    if (this.gate.open < 0.82) {
      const g = this.level.gate;
      solids.push({ x: g.x, y: g.y, w: g.w, h: g.h, kind: 'gate', id: 'gate' });
    }
    this.activeSolids = solids;
  }

  /** Сдвинуть платформы и лифты по их циклам и пересчитать, какие блоки сейчас твёрдые. */
  private updateMovers(dt: number): void {
    this.moverTime += dt;
    const defs = this.level.movers ?? [];
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i]!;
      const m = this.movers[i];
      if (!m) continue;
      const prevX = m.x;
      const prevY = m.y;
      const k = 0.5 - 0.5 * Math.cos((this.moverTime / Math.max(0.2, def.period) + (def.phase ?? 0)) * Math.PI * 2);
      const off = def.travel * k;
      m.x = def.x + (def.axis === 'x' ? off : 0);
      m.y = def.y + (def.axis === 'y' ? off : 0);
      m.dx = m.x - prevX;
      m.dy = m.y - prevY;
    }
    this.blinkOn = this.level.solids.map((s) => {
      if (!s.blink) return true;
      const cycle = s.blink.on + s.blink.off;
      const t = (((this.moverTime + (s.blink.phase ?? 0)) % cycle) + cycle) % cycle;
      return t < s.blink.on;
    });
  }

  /** Перенести игроков, которые стоят на движущейся платформе или лифте. */
  private carryOnMovers(): void {
    for (const m of this.movers) {
      if (m.dx === 0 && m.dy === 0) continue;
      for (const p of this.players) {
        const onTop = p.onGround && Math.abs(p.y - m.y) < 8 && p.x >= m.x - 10 && p.x <= m.x + m.def.w + 10;
        if (!onTop) continue;
        p.x = clamp(p.x + m.dx, 0, this.level.width - 20);
        p.y += m.dy;
      }
    }
  }

  /** Ветер: сносит игрока в горизонтальной зоне, пока он в ней находится. */
  private applyWind(player: Player, dt: number): void {
    let force = 0;
    for (const w of this.level.wind ?? []) {
      if (player.x >= w.x1 && player.x <= w.x2 && player.y >= w.y1 && player.y <= w.y2) force += w.force;
    }
    if (force !== 0) player.x = clamp(player.x + force * dt, 0, this.level.width - 20);
  }

  /** Ветер сдувает и торт: сдвигает оба края подноса, если центр в зоне ветра. */
  private applyWindToCargo(dt: number): void {
    const c = this.cargo.center;
    let force = 0;
    for (const w of this.level.wind ?? []) {
      if (c.x >= w.x1 && c.x <= w.x2 && c.y >= w.y1 && c.y <= w.y2) force += w.force;
    }
    if (force === 0) return;
    const shift = clamp(force * dt * 0.55, -12, 12);
    for (const e of this.cargo.endpoints) e.x = clamp(e.x + shift, 12, this.level.width - 12);
  }

  /** Секретные звёзды: подобрать, если игрок коснулся звезды. */
  private updateSecrets(): void {
    const defs = this.level.secrets ?? [];
    for (let i = 0; i < defs.length; i++) {
      if (this.secretCollected[i]) continue;
      const s = defs[i]!;
      for (const p of this.players) {
        const dx = p.x - s.x;
        const dy = p.y - 44 - s.y;
        if (dx * dx + dy * dy <= 46 * 46) {
          this.secretCollected[i] = true;
          this.particles.stars(s.x, s.y, 14, '#ffe36e');
          this.particles.floatText(s.x, s.y - 40, 'Секретная звезда!', '#ffe36e', 18, 1.1);
          this.showToast('Секретная звезда найдена!', 2.0);
          break;
        }
      }
    }
  }

  // ───────────────────────── Захват, отпускание, скольжение ─────────────────────────

  private toggleGrab(playerIndex: number): void {
    const player = this.players[playerIndex]!;
    if (this.state !== 'playing' || this.cargo.broken) return;

    if (player.holding) {
      this.releaseGrip(playerIndex, 'manual');
      return;
    }

    const center = this.cargo.center;
    const side: -1 | 1 = player.x < center.x ? -1 : 1;
    const slotIndex = side === -1 ? 0 : 1;

    // Один край подноса — одна верёвка. Второй игрок занимает второй край.
    if (this.cargo.ropes[slotIndex]) {
      player.say('Занято!', 'alert', 1.05);
      player.setMood('wink', 0.8);
      this.particles.floatText(player.x, player.y - 116, 'Занято!', '#ffd35a', 16, 0.8);
      return;
    }

    const handle = this.cargo.handle(side);
    const hand = player.hand;
    const dist = Math.hypot(handle.x - hand.x, handle.y - hand.y);
    if (dist > CARGO.grabReach) {
      player.say('Не дотянуться!', 'alert', 1.05);
      player.setMood('worried', 0.8);
      this.particles.floatText(player.x, player.y - 116, 'Ближе!', '#ffd35a', 16, 0.8);
      return;
    }

    this.cargo.attachRope(side, player);
    this.cargo.shake = Math.min(1, this.cargo.shake + 0.02);
    player.say(pick(GRAB_WORDS), 'normal', 0.95);
    player.setMood('happy', 0.6);
    this.audio.grab();
    this.particles.ring(hand.x, hand.y, '#fff7e4', 8, 0.3);

    if (this.cargo.hooked && this.cargo.heldByBoth) {
      this.cargo.detachHook();
    }
  }

  private releaseGrip(playerIndex: number, reason: 'manual' | 'slip' | 'system'): void {
    const player = this.players[playerIndex]!;
    if (!player.holding || player.gripSlot === 0) return;
    this.cargo.detachRope(player.gripSlot);

    if (reason === 'manual') {
      this.audio.release();
      player.say(pick(RELEASE_WORDS), 'normal', 1.0);
      player.setMood('happy', 0.5);
      this.particles.floatText(player.x, player.y - 112, 'Отпустил', '#fff7e4', 15, 0.75);
    } else if (reason === 'slip') {
      this.audio.slip();
      player.say('Ой, выскользнул!', 'alert', 1.6);
      player.setMood('scared', 1.5);
      this.particles.sweat(player.x, player.y - 86, player.facing);
      this.particles.sweat(player.x, player.y - 78, player.facing);
      this.particles.floatText(player.x, player.y - 118, 'Выскользнул!', '#ffd35a', 17, 1.0);
      this.cameraShake = Math.min(1, this.cameraShake + 0.28);
    }
  }

  private updateGrip(dt: number): void {
    for (let i = 0; i < 2; i++) {
      const player = this.players[i]!;
      if (!player.holding || player.gripSlot === 0) {
        player.ropeLoad = 0;
        player.gripStrength = Math.min(1, player.gripStrength + dt * 0.5);
        continue;
      }
      const slotIndex = player.gripSlot === -1 ? 0 : 1;
      const solverLoad = this.cargo.lastLoad[slotIndex]!;
      // Перекос по высоте: один прыгает или падает, второй стоит.
      // Синхронный прыжок почти не создаёт разницы скоростей и не тратит хватку.
      const other = this.players[1 - i]!;
      let jumpLoad = 0;
      if (other.holding) {
        const vyDiff = Math.abs(player.vy - other.vy);
        jumpLoad = clamp((vyDiff - 200) / 480, 0, 1) * 0.9;
      }
      const load = Math.max(solverLoad, jumpLoad);
      player.ropeLoad = load;

      if (load > 0.32) {
        player.gripStrength -= dt * (load - 0.2) * 3.0;
      } else {
        player.gripStrength = Math.min(1, player.gripStrength + dt * 0.35);
      }

      if (load > 0.56 || player.gripStrength < 0.45) {
        player.setMood('worried', 0.25);
        if (this.sweatTimers[i]! <= 0) {
          this.sweatTimers[i] = 0.22;
          this.particles.sweat(player.x + player.facing * 8, player.y - 82, player.facing);
        }
      }

      if (player.gripStrength <= 0) {
        this.releaseGrip(i, 'slip');
      }
    }
  }

  // ───────────────────────── Крюк ─────────────────────────

  private tryHook(playerIndex: number): void {
    if (this.state !== 'playing' || this.cargo.broken) return;
    const player = this.players[playerIndex]!;
    const hook = this.level.hook;
    if (!hook) return;
    const center = this.cargo.center;
    const nearHook = Math.abs(player.x - hook.x) <= 150 && Math.abs(player.y - 370) < 240;

    if (this.cargo.hooked) {
      if (!nearHook) return;
      this.cargo.detachHook();
      this.particles.floatText(center.x, center.y - 64, 'Сняли с крюка!', '#fff7e4', 17, 0.9);
      player.say('Снял!', 'normal', 0.9);
      return;
    }

    if (
      nearHook &&
      Math.abs(center.x - hook.x) <= 92 &&
      center.y >= hook.y + 30 &&
      center.y <= hook.y + 245
    ) {
      // Отпускаем верёвки и подвешиваем торт — руки свободны для прыжков.
      for (let i = 0; i < 2; i++) {
        const holder = this.players[i]!;
        if (holder.holding && holder.gripSlot !== 0) {
          const wasSlot = holder.gripSlot;
          this.cargo.detachRope(wasSlot);
        }
        holder.releaseGripState();
      }
      this.cargo.attachHook(hook.x, hook.y, CARGO.hookRope);
      this.showToast('Торт на крюке! Прыгайте на берег и хватайтесь снова.', 2.6);
    }
  }

  private handleHookAttached(): void {
    const hook = this.level.hook;
    if (!hook) return;
    this.audio.hookClang();
    this.particles.stars(hook.x, hook.y, 11, '#ffe36e');
    this.particles.ring(hook.x, hook.y, '#fff7e4', 12, 0.45);
    const c = this.cargo.center;
    this.particles.floatText(c.x, c.y - 72, 'На крюке!', '#ffe36e', 20, 1.0);
    this.cameraShake = Math.min(1, this.cameraShake + 0.16);
    for (const p of this.players) p.setMood('happy', 0.6);
  }

  private handleHookDetached(): void {
    this.audio.unhook();
    const c = this.cargo.center;
    this.particles.ring(c.x, c.y - 46, '#fff7e4', 10, 0.36);
    this.particles.sparks(c.x, c.y - 46, 6, '#ffe36e');
    if (this.cargo.heldByBoth) {
      this.players[0].say('Поймали!', 'joy', 0.9);
      this.players[1].say('Есть!', 'joy', 0.9);
    }
  }

  // ───────────────────────── Урон торту ─────────────────────────

  private handleCargoImpact(speed: number, x: number, y: number): void {
    const amount = clamp((speed - 260) * 0.013, 0.25, 18);
    const rounded = Math.round(amount * 10) / 10;
    this.damageCargo(rounded, 'impact', {
      x,
      y,
      quiet: rounded < 1.0,
      float: `−${Math.max(1, Math.round(rounded))}%`,
    });
  }

  private handleCargoTilt(amount: number, x: number, y: number): void {
    const rounded = Math.round(amount * 10) / 10;
    this.damageCargo(rounded, 'tilt', {
      x,
      y: y - 36,
      quiet: rounded < 0.9,
      float: rounded >= 2.5 ? 'Кренится!' : undefined,
    });
  }

  private handleYank(playerIndex: number, stretch: number): void {
    const amount = clamp((stretch - 22) * 0.035, 0.25, 2.8);
    const rounded = Math.round(amount * 10) / 10;
    const player = this.players[playerIndex]!;
    player.say(pick(YANK_WORDS), 'alert', 0.9);
    player.setMood('worried', 0.9);
    const c = this.cargo.center;
    this.damageCargo(rounded, 'yank', {
      x: c.x,
      y: c.y - 52,
      quiet: rounded < 1.0,
      float: 'Дёрг!',
    });
  }

  private damageCargo(amount: number, reason: DamageReason, opts: DamageOptions = {}): void {
    if (this.state !== 'playing' || this.cargo.broken || amount <= 0) return;
    const before = this.cargo.integrity;
    const after = this.cargo.applyDamage(amount);
    const applied = before - after;
    if (applied > 0.05) {
      this.damageLog.push({ t: Math.round(this.time * 100) / 100, amount: Math.round(applied * 10) / 10, reason });
      if (this.damageLog.length > 80) this.damageLog.shift();
    }

    this.cameraShake = Math.min(1, this.cameraShake + Math.min(0.45, 0.035 + applied * 0.032));
    this.damageFlash = Math.min(0.6, this.damageFlash + Math.min(0.5, applied * 0.032 + 0.025));

    if (opts.x != null && opts.y != null) {
      const count = clamp(Math.round(applied * 1.25) + 2, 2, 15);
      this.particles.crumbs(opts.x, opts.y, opts.quiet ? Math.min(4, count) : count, 190 + applied * 16);
      if (!opts.quiet) {
        this.particles.floatText(
          opts.x,
          opts.y - 20,
          opts.float ?? `−${Math.max(1, Math.round(applied))}%`,
          applied >= 6 ? '#ffb3a8' : '#fff7e4',
          applied >= 6 ? 23 : 19,
          0.95,
        );
      }
    }

    if (reason === 'impact') {
      this.audio.impact(clamp(applied / 11, 0.12, 1));
      this.audio.crack(clamp(applied, 0.4, 8));
    } else if (applied >= 0.45) {
      this.audio.crack(clamp(applied, 0.4, 7));
      if (applied >= 3.5) this.audio.impact(0.55);
    }

    if (after <= 0) {
      this.breakCargo(reason);
      return;
    }

    // Смешные реакции при переходе порогов целостности.
    const thresholds = [65, 40, 18];
    let level = 0;
    for (const t of thresholds) {
      if (after < t) level++;
    }
    if (level > this.bandLevel) {
      this.bandLevel = level;
      if (level === 1) {
        this.reactBoth('Ой-ой...', 'worried', 'Торт помялся!');
      } else if (level === 2) {
        this.reactBoth('Держим крепче!', 'worried', 'Торт осыпается!');
      } else if (level >= 3) {
        this.reactBoth('Мамочки!', 'scared', 'Ещё удар — и всё!');
      }
    }
  }

  private reactBoth(text: string, mood: 'worried' | 'scared', toast: string): void {
    this.players[0].say(text, 'alert', 1.5);
    this.players[1].say(text, 'alert', 1.5);
    this.players[0].setMood(mood, 1.8);
    this.players[1].setMood(mood, 1.8);
    this.showToast(toast, 1.7);
  }

  private breakCargo(reason: DamageReason): void {
    this.failReason = FAIL_REASONS[reason] ?? FAIL_REASONS.other!;
    const center = this.cargo.center;
    for (const p of this.players) {
      p.releaseGripState();
      p.say(pick(['ТОРТ!!!', 'НЕЕЕТ!', 'МЫ ЕГО РАЗБИЛИ!']), 'sad', 2.4);
      p.setMood('scared', 2.5);
    }
    this.cargo.breakApart();

    this.state = 'lost';
    this.audio.impact(1);
    this.audio.crack(12);
    this.audio.lose();
    this.audio.setMusicActive(false);

    this.cameraShake = 1;
    this.damageFlash = 0.6;
    this.particles.crumbs(center.x, center.y, 54, 640);
    this.particles.crumbs(center.x, center.y - 10, 22, 430, ['#fff7e4', '#ff7ba0', '#ffd35a']);
    this.particles.stars(center.x, center.y - 20, 14, '#ffe36e');
    this.particles.ring(center.x, center.y, '#fff7e4', 20, 0.7);
    this.particles.floatText(center.x, center.y - 84, pick(['ХРУСЬ!', 'ХЛОБЫСЬ!', 'БАБАХ!']), '#ffd35a', 36, 1.4);
  }

  // ───────────────────────── Ямы, шипы, падения ─────────────────────────

  private checkCargoPit(): void {
    const center = this.cargo.center;
    if (center.y < 770) return;

    const inPit = this.level.pits.some((pit) => center.x > pit.x1 - 20 && center.x < pit.x2 + 20);
    if (!inPit) {
      // На всякий случай: если торт улетел за пределы мира.
      this.respawnAllAtCheckpoint('Торт улетел не туда. −25%', 25, center.x, center.y);
      return;
    }

    this.particles.jam(center.x, 690, 18);
    this.particles.floatText(center.x, 636, 'БУЛЬК!', '#ffd0dc', 30, 1.2);
    this.audio.splash();
    this.cameraShake = Math.min(1, this.cameraShake + 0.5);

    if (this.state !== 'playing') return;
    const before = this.cargo.integrity;
    this.damageCargo(32, 'pit', { quiet: true });
    if (this.state !== 'playing') return;
    if (before > 0) {
      this.respawnAllAtCheckpoint('Торт упал в джем! −32%', 0, center.x, center.y);
    }
  }

  private respawnAllAtCheckpoint(message: string, extraDamage: number, fx: number, fy: number): void {
    if (extraDamage > 0) {
      this.damageCargo(extraDamage, 'fall', { quiet: true });
      if (this.state !== 'playing') return;
    }
    const cp = this.currentCheckpoint();
    for (const p of this.players) {
      p.releaseGripState();
    }
    this.cargo.reset(cp.cargo[0], cp.cargo[1], this.cargo.integrity);
    this.players[0].resetAt(cp.p1[0], cp.p1[1]);
    this.players[1].resetAt(cp.p2[0], cp.p2[1]);
    this.players[0].say('Фух, почти...', 'sad', 1.3);
    this.players[1].say('Ещё разок!', 'normal', 1.3);
    this.players[0].setMood('worried', 1.2);
    this.players[1].setMood('worried', 1.2);
    this.cameraShake = Math.min(1, this.cameraShake + 0.55);
    this.particles.ring(cp.cargo[0], cp.cargo[1], '#fff7e4', 18, 0.55);
    this.particles.stars(cp.cargo[0], cp.cargo[1] - 30, 8, '#fff7e4');
    this.particles.jam(fx, Math.min(fy, 692), 8);
    this.cameraX = clamp(cp.cargo[0] + 70 - VIEW_W / 2, 0, this.level.width - VIEW_W);
    this.showToast(`${message} Возврат к контрольной точке.`, 2.8);
  }

  private respawnPlayerAfterFall(index: number): void {
    const player = this.players[index]!;
    const fx = player.x;
    this.particles.jam(fx, 692, 14);
    this.audio.splash();
    if (player.holding && player.gripSlot !== 0) {
      this.cargo.detachRope(player.gripSlot);
    }
    player.releaseGripState();
    const cp = this.currentCheckpoint();
    const pos = index === 0 ? cp.p1 : cp.p2;
    player.resetAt(pos[0], pos[1]);
    player.say(pick(['Я в джеме!', 'Бульк...', 'Спасите!']), 'alert', 1.35);
    player.setMood('scared', 1.2);
    this.particles.ring(pos[0], pos[1] - 28, '#fff7e4', 12, 0.42);
    this.particles.stars(pos[0], pos[1] - 50, 4, '#ffe36e');
    this.cameraShake = Math.min(1, this.cameraShake + 0.22);
    const other = this.players[index === 0 ? 1 : 0]!;
    if (other.y < PLAYER.pitY) other.say(pick(['Ты где?!', 'Держись!']), 'alert', 1.0);
  }

  private checkHazards(dt: number): void {
    for (const hz of this.level.hazards) {
      // Игроки: обжигаются и отскакивают, но не теряют здоровье.
      for (const p of this.players) {
        if (p.stepCooldown > 0) continue;
        const half = p.w / 2;
        const hit =
          p.x + half > hz.x &&
          p.x - half < hz.x + hz.w &&
          p.y > hz.y &&
          p.y - p.h < hz.y + hz.h;
        if (!hit) continue;
        const dir = p.x < hz.x + hz.w / 2 ? -1 : 1;
        p.vx = dir * 310;
        p.vy = -430;
        p.onGround = false;
        p.onSlope = null;
        p.stepCooldown = 0.55;
        p.say('Ай! Горячо!', 'alert', 1.2);
        p.setMood('scared', 1.1);
        this.audio.spike();
        this.particles.sparks(p.x, p.y - 8, 8, '#ffb347');
        this.particles.floatText(p.x, p.y - 100, 'Ай!', '#ffb347', 19, 0.8);
        this.cameraShake = Math.min(1, this.cameraShake + 0.15);
      }

      // Торт: шипы быстро уменьшают целостность, пока груз касается их.
      let cargoHit = false;
      for (const ep of this.cargo.endpoints) {
        const cx = clamp(ep.x, hz.x, hz.x + hz.w);
        const cy = clamp(ep.y, hz.y, hz.y + hz.h);
        const d = Math.hypot(ep.x - cx, ep.y - cy);
        if (d < CARGO.radius - 4) {
          cargoHit = true;
          break;
        }
      }
      if (cargoHit) {
        this.spikeTick -= dt;
        for (let i = 0; i < 2; i++) {
          this.spikeSparkTimers[i] = Math.max(0, (this.spikeSparkTimers[i] ?? 0) - dt);
          if (this.spikeSparkTimers[i]! <= 0) {
            this.spikeSparkTimers[i] = 0.09;
            const c = this.cargo.center;
            this.particles.sparks(clamp(c.x, hz.x, hz.x + hz.w), hz.y, 3, '#ffd35a');
          }
        }
        if (this.spikeTick <= 0) {
          this.spikeTick = 0.1;
          const c = this.cargo.center;
          this.damageCargo(3.6, 'spikes', {
            x: clamp(c.x, hz.x + 10, hz.x + hz.w - 10),
            y: hz.y,
            quiet: true,
          });
          if (this.state !== 'playing') return;
        }
      }
    }
    if (this.spikeTick < 0) this.spikeTick = 0;
  }

  // ───────────────────────── Контрольные точки и финиш ─────────────────────────

  private currentCheckpoint(): CheckpointDef {
    return this.level.checkpoints[this.checkpointIndex] ?? this.level.checkpoints[0]!;
  }

  private maybeAdvanceCheckpoint(): void {
    while (true) {
      const next = this.level.checkpoints[this.checkpointIndex + 1];
      if (!next) return;
      const t = next.trigger;
      const p1 = this.players[0];
      const p2 = this.players[1];
      const cargoReady =
        this.cargo.onGround &&
        !this.cargo.hooked &&
        !this.cargo.broken &&
        this.cargo.center.x >= t.minCargoX;
      if (
        cargoReady &&
        p1.onGround &&
        p2.onGround &&
        p1.x >= t.minP1X &&
        p2.x >= t.minP2X
      ) {
        this.checkpointIndex++;
        const cp = this.currentCheckpoint();
        const c = this.cargo.center;
        this.audio.checkpoint();
        this.particles.ring(c.x, c.y - 20, '#ffe36e', 14, 0.5);
        this.particles.stars(c.x, c.y - 40, 9, '#ffe36e');
        for (const p of this.players) {
          this.particles.stars(p.x, p.y - 80, 5, '#ffe36e');
          p.setMood('joy', 1.2);
          p.say(pick(['Дошли!', 'Ура!', 'Дальше!']), 'joy', 1.1);
        }
        this.particles.floatText(c.x, c.y - 86, 'Контрольная точка!', '#ffe36e', 22, 1.3);
        this.showToast(`Контрольная точка: ${cp.label.toLowerCase()}`, 2.1);
      } else {
        return;
      }
    }
  }

  private win(): void {
    this.state = 'won';
    this.players[0].setMood('joy', 99);
    this.players[1].setMood('joy', 99);
    this.players[0].say('Донесли!!!', 'joy', 3);
    this.players[1].say('Шедевр!', 'joy', 3);
    for (const p of this.players) p.releaseGripState();
    this.audio.win();
    this.audio.setMusicActive(false);
    this.cameraShake = Math.min(1, this.cameraShake + 0.25);
    this.particles.confetti(this.cameraX, 150);
    const c = this.cargo.center;
    this.particles.stars(c.x, c.y - 50, 24, '#ffe36e');
    this.particles.stars(c.x - 60, c.y - 70, 10, '#ff8fa3');
    this.particles.stars(c.x + 60, c.y - 70, 10, '#7fe3ff');
    this.particles.floatText(c.x, c.y - 96, 'ДОСТАВЛЕНО!', '#ffe36e', 30, 1.8);
  }

  // ───────────────────────── Вспомогательная физика ─────────────────────────

  private separatePlayers(): void {
    const a = this.players[0];
    const b = this.players[1];
    const dx = b.x - a.x;
    const overlapX = a.w / 2 + b.w / 2 - Math.abs(dx);
    const verticalOverlap = Math.min(a.y, b.y) - Math.max(a.y - a.h, b.y - b.h);
    if (overlapX <= 0 || verticalOverlap <= 10) return;

    const dir = dx >= 0 ? 1 : -1;
    const push = overlapX / 2 + 0.2;
    a.x -= dir * push;
    b.x += dir * push;
    a.x = clamp(a.x, 18, this.level.width - 18);
    b.x = clamp(b.x, 18, this.level.width - 18);
  }

  /**
   * Не даём игрокам растянуть связку «руки — верёвка — поднос — верёвка — руки»
   * дальше её физического предела (92 + 94 + 94 px). Иначе верёвки бы рвались
   * или бесконечно натягивались. На пределе игроки просто упираются друг в друга
   * через торт: это и есть максимальный подъём груза.
   */
  private limitHoldingSpan(): void {
    const cargo = this.cargo;
    const left = cargo.ropes[0];
    const right = cargo.ropes[1];

    if (cargo.hooked && (left == null) !== (right == null)) {
      const holder = left ?? right;
      if (!holder) return;
      const hook = this.level.hook;
      if (!hook) return;
      const maxReach = 244;
      if (Math.abs(holder.x - hook.x) > maxReach) {
        holder.x = hook.x + Math.sign(holder.x - hook.x) * maxReach;
      }
      return;
    }

    if (!left || !right) return;
    const maxSpan = CARGO.rod + 2 * CARGO.rope - 6;
    const dx = right.hand.x - left.hand.x;
    const dy = right.hand.y - left.hand.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxSpan) return;

    const maxDx = Math.sqrt(Math.max(0, maxSpan * maxSpan - dy * dy));
    if (Math.abs(dx) > maxDx) {
      const excess = Math.abs(dx) - maxDx;
      const sign = dx >= 0 ? 1 : -1;
      left.x = clamp(left.x + sign * excess * 0.5, 18, this.level.width - 18);
      right.x = clamp(right.x - sign * excess * 0.5, 18, this.level.width - 18);
    }
  }

  private updateCamera(dt: number, snap: boolean): void {
    const xs = [this.players[0].x, this.players[1].x, this.cargo.center.x];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const center = (minX + maxX) / 2;
    const look = (this.players[0].vx + this.players[1].vx) * 0.16;
    const target = clamp(center + look - VIEW_W / 2, 0, this.level.width - VIEW_W);
    if (snap) {
      this.cameraX = target;
    } else {
      this.cameraX += (target - this.cameraX) * (1 - Math.exp(-dt * 4.2));
    }
  }

  // ───────────────────────── Онлайн: снимки состояния и вид гостя ─────────────────────────

  /** Полный снимок для сети: хост рассылает его гостю 12 раз в секунду. */
  getNetSnapshot(): NetSnapshot {
    const c = this.cargo;
    return {
      v: 1,
      level: this.levelIndex,
      state: this.state,
      time: this.time,
      worldTime: this.worldTime,
      checkpoint: this.checkpointIndex,
      gateOpen: this.gate.open,
      gateTarget: this.gate.target,
      plates: this.plateState.map((plate) => ({ pressed: plate.pressed, amount: plate.amount })),
      cameraX: this.cameraX,
      cameraShake: this.cameraShake,
      damageFlash: this.damageFlash,
      toast: this.toastText,
      toastTime: this.toastTime,
      failReason: this.failReason,
      p1: packPlayer(this.players[0]),
      p2: packPlayer(this.players[1]),
      cargo: {
        lx: c.left.x,
        ly: c.left.y,
        lvx: c.left.vx,
        lvy: c.left.vy,
        rx: c.right.x,
        ry: c.right.y,
        rvx: c.right.vx,
        rvy: c.right.vy,
        angle: c.angle,
        angularVel: c.angularVel,
        integrity: c.integrity,
        broken: c.broken,
        breakTime: c.breakTime,
        hooked: c.hooked,
        shake: c.shake,
        hitFlash: c.hitFlash,
        ropes: [c.ropes[0] != null, c.ropes[1] != null],
        stretch: [c.lastStretch[0], c.lastStretch[1]],
        load: [c.lastLoad[0], c.lastLoad[1]],
      },
    };
  }

  /**
   * Гость получает снимок хоста: мгновенно применяет дискретные поля (состояние,
   * целостность, захваты, тосты), а позиции запоминает как цель для интерполяции.
   * При телепорте (старт, рестарт, возврат на чекпоинт) позиции ставятся сразу.
   */
  applyNetSnapshot(snap: NetSnapshot, snapNow = false): void {
    const now = performance.now();
    const prev = this.netSnap;
    const safeLevel = Math.max(0, Math.min(this.levels.length - 1, Math.floor(snap.level)));
    const levelChanged = safeLevel !== this.levelIndex;
    if (levelChanged) {
      this.levelIndex = safeLevel;
      this.resetRun();
    }

    const jumpDistance = prev
      ? Math.max(
          Math.abs(snap.p1.x - this.players[0].x),
          Math.abs(snap.p1.y - this.players[0].y),
          Math.abs(snap.p2.x - this.players[1].x),
          Math.abs(snap.p2.y - this.players[1].y),
          Math.abs(snap.cargo.lx - this.cargo.left.x),
          Math.abs(snap.cargo.ly - this.cargo.left.y),
          Math.abs(snap.cargo.rx - this.cargo.right.x),
          Math.abs(snap.cargo.ry - this.cargo.right.y),
        )
      : 0;
    const teleport =
      snapNow ||
      !prev ||
      levelChanged ||
      (snap.state === 'playing' && prev.state !== 'playing') ||
      snap.time + 0.02 < prev.time ||
      jumpDistance > 340;

    const targetFrom = {
      p1x: snap.p1.x,
      p1y: snap.p1.y,
      p2x: snap.p2.x,
      p2y: snap.p2.y,
      lx: snap.cargo.lx,
      ly: snap.cargo.ly,
      rx: snap.cargo.rx,
      ry: snap.cargo.ry,
      angle: snap.cargo.angle,
      gate: snap.gateOpen,
      cameraX: snap.cameraX,
      plate0: snap.plates[0]?.amount ?? 0,
      plate1: snap.plates[1]?.amount ?? 0,
    };
    const from = teleport
      ? { ...targetFrom }
      : {
          p1x: this.players[0].x,
          p1y: this.players[0].y,
          p2x: this.players[1].x,
          p2y: this.players[1].y,
          lx: this.cargo.left.x,
          ly: this.cargo.left.y,
          rx: this.cargo.right.x,
          ry: this.cargo.right.y,
          angle: this.cargo.angle,
          gate: this.gate.open,
          cameraX: this.cameraX,
          plate0: this.plateState[0]?.amount ?? 0,
          plate1: this.plateState[1]?.amount ?? 0,
        };

    if (prev && !teleport) this.playNetFx(prev, snap);

    // Дискретные поля.
    this.state = snap.state;
    this.time = Math.max(0, snap.time);
    this.checkpointIndex = Math.max(0, Math.min(this.level.checkpoints.length - 1, Math.round(snap.checkpoint)));
    this.failReason = snap.failReason;
    this.gate.target = snap.gateTarget > 0.5 ? 1 : 0;
    const cargoSnap = snap.cargo;
    this.cargo.integrity = clamp(cargoSnap.integrity, 0, CARGO.maxIntegrity);
    this.cargo.broken = cargoSnap.broken;
    this.cargo.breakTime = Math.max(0, cargoSnap.breakTime);
    this.cargo.hooked = cargoSnap.hooked;
    this.cargo.hookX = this.level.hook?.x ?? 0;
    this.cargo.hookY = this.level.hook?.y ?? 0;
    this.cargo.hookLength = CARGO.hookRope;
    this.cargo.angularVel = cargoSnap.angularVel;
    this.cargo.shake = clamp(cargoSnap.shake, 0, 1);
    this.cargo.hitFlash = clamp(cargoSnap.hitFlash, 0, 1);
    for (let i = 0; i < 2; i++) {
      this.cargo.lastStretch[i] = cargoSnap.stretch[i] ?? 0;
      this.cargo.lastLoad[i] = clamp(cargoSnap.load[i] ?? 0, 0, 1);
      this.cargo.ropes[i] = cargoSnap.ropes[i] && !cargoSnap.broken ? this.players[i]! : null;
    }

    this.activeSolids = [...this.level.solids];
    if (snap.gateOpen < 0.82) {
      const g = this.level.gate;
      this.activeSolids.push({ x: g.x, y: g.y, w: g.w, h: g.h, kind: 'gate', id: 'gate' });
    }

    const nextPlayers: [NetPlayerState, NetPlayerState] = [snap.p1, snap.p2];
    for (let i = 0; i < 2; i++) {
      const p = this.players[i]!;
      const s = nextPlayers[i]!;
      p.vx = s.vx;
      p.vy = s.vy;
      p.onGround = s.onGround;
      p.facing = s.facing === -1 ? -1 : 1;
      p.holding = s.holding;
      p.gripSlot = s.gripSlot === -1 || s.gripSlot === 1 ? s.gripSlot : 0;
      p.gripStrength = clamp(s.gripStrength, 0, 1);
      p.ropeLoad = clamp(s.ropeLoad, 0, 1);
      p.mood = NET_MOODS.includes(s.mood) ? s.mood : 'idle';
      p.moodTimer = Math.max(0, s.moodTimer);
      if (s.bubble !== p.bubble) {
        p.bubble = s.bubble;
        p.bubbleMax = Math.max(0.1, s.bubbleTime);
      } else if (s.bubbleTime > p.bubbleMax) {
        p.bubbleMax = s.bubbleTime;
      }
      p.bubbleTime = Math.max(0, s.bubbleTime);
      p.bubbleKind = NET_BUBBLE_KINDS.includes(s.bubbleKind) ? s.bubbleKind : 'normal';
      if (p.bubbleTime <= 0) p.bubble = '';
    }

    this.netFrom = from;
    this.netSnap = snap;
    this.netElapsed = 0;
    this.netInterval = prev ? clamp((now - this.netLastAt) / 1000, 0.04, 0.3) : 1 / 12;
    this.netLastAt = now;

    this.cameraShake = clamp(snap.cameraShake, 0, 1.5);
    this.damageFlash = clamp(snap.damageFlash, 0, 1);
    this.toastText = snap.toast;
    this.toastTime = Math.max(0, snap.toastTime);

    for (let i = 0; i < 2; i++) {
      const st = this.plateState[i]!;
      const sg = snap.plates[i];
      st.pressed = sg?.pressed ?? false;
    }

    if (teleport) {
      this.players[0].x = snap.p1.x;
      this.players[0].y = snap.p1.y;
      this.players[1].x = snap.p2.x;
      this.players[1].y = snap.p2.y;
      for (const p of this.players) {
        p.shadowY = p.y;
        p.runPhase = 0;
      }
      this.cargo.left.x = snap.cargo.lx;
      this.cargo.left.y = snap.cargo.ly;
      this.cargo.right.x = snap.cargo.rx;
      this.cargo.right.y = snap.cargo.ry;
      this.cargo.angle = snap.cargo.angle;
      this.gate.open = clamp(snap.gateOpen, 0, 1);
      this.cameraX = snap.cameraX;
      this.plateState[0]!.amount = clamp(targetFrom.plate0, 0, 1);
      this.plateState[1]!.amount = clamp(targetFrom.plate1, 0, 1);
      this.worldTime = snap.worldTime;
      if (snap.state === 'lost' || snap.state === 'won') {
        this.particles.clear();
      }
    }
  }

  /**
   * Плавное движение гостя между снимками: позиции игроков, краёв подноса, угол
   * торта, ворота и камера едут от предыдущего показанного значения к новому.
   * После прихода снимка слегка экстраполируем по скорости (не дольше 55 мс).
   */
  updateGuestView(dt: number): void {
    this.worldTime += dt;
    const snap = this.netSnap;
    if (!snap) {
      this.particles.update(dt);
      return;
    }

    this.netElapsed += dt;
    const t = clamp(this.netElapsed / this.netInterval, 0, 1);
    const extra = clamp(this.netElapsed - this.netInterval, 0, 0.055);
    const from = this.netFrom;
    const p1 = this.players[0];
    const p2 = this.players[1];
    const s1 = snap.p1;
    const s2 = snap.p2;
    const sc = snap.cargo;

    p1.x = lerp(from.p1x, s1.x, t) + (extra > 0 ? s1.vx * extra : 0);
    p1.y = lerp(from.p1y, s1.y, t) + (extra > 0 && !s1.onGround ? s1.vy * extra : 0);
    p2.x = lerp(from.p2x, s2.x, t) + (extra > 0 ? s2.vx * extra : 0);
    p2.y = lerp(from.p2y, s2.y, t) + (extra > 0 && !s2.onGround ? s2.vy * extra : 0);
    this.cargo.left.x = lerp(from.lx, sc.lx, t) + (extra > 0 ? sc.lvx * extra : 0);
    this.cargo.left.y = lerp(from.ly, sc.ly, t) + (extra > 0 ? sc.lvy * extra : 0);
    this.cargo.right.x = lerp(from.rx, sc.rx, t) + (extra > 0 ? sc.rvx * extra : 0);
    this.cargo.right.y = lerp(from.ry, sc.ry, t) + (extra > 0 ? sc.rvy * extra : 0);
    this.cargo.angle = lerp(from.angle, sc.angle, t) + (extra > 0 ? sc.angularVel * extra : 0);
    this.gate.open = clamp(lerp(from.gate, snap.gateOpen, t), 0, 1);
    this.plateState[0]!.amount = clamp(lerp(from.plate0, snap.plates[0]?.amount ?? 0, t), 0, 1);
    this.plateState[1]!.amount = clamp(lerp(from.plate1, snap.plates[1]?.amount ?? 0, t), 0, 1);
    this.cameraX = lerp(from.cameraX, snap.cameraX, t);

    this.toastTime = Math.max(0, this.toastTime - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.cargo.shake = Math.max(0, this.cargo.shake - dt * 1.75);
    this.cargo.hitFlash = Math.max(0, this.cargo.hitFlash - dt * 3.8);
    if (this.cargo.broken) this.cargo.breakTime += dt;

    for (let i = 0; i < 2; i++) {
      const p = this.players[i]!;
      p.animTime += dt;
      p.moodTimer = Math.max(0, p.moodTimer - dt);
      p.bubbleTime = Math.max(0, p.bubbleTime - dt);
      if (p.bubbleTime <= 0) p.bubble = '';
      p.landBounce = Math.max(0, p.landBounce - dt * 4.5);
      p.squash += (1 - p.squash) * Math.min(1, dt * 14);
      if (p.onGround && Math.abs(p.vx) > 30) {
        p.runPhase += dt * (7.5 + Math.abs(p.vx) * 0.022);
        p.dustTimer += dt;
        if (p.dustTimer > 0.17) {
          p.dustTimer = 0;
          this.particles.dust(p.x - p.facing * 7, p.y, -p.facing, 2, '#fff0d0');
        }
      } else {
        p.dustTimer = Math.min(p.dustTimer, 0.12);
      }
      if (p.onGround) p.shadowY = p.y;
    }

    this.particles.update(dt);
  }

  /** Звуки и частицы гостя по разнице двух соседних снимков хоста. */
  private playNetFx(prev: NetSnapshot, snap: NetSnapshot): void {
    const prevPlayers: [NetPlayerState, NetPlayerState] = [prev.p1, prev.p2];
    const nextPlayers: [NetPlayerState, NetPlayerState] = [snap.p1, snap.p2];
    for (let i = 0; i < 2; i++) {
      const a = prevPlayers[i]!;
      const b = nextPlayers[i]!;
      if (b.vy < -260 && a.vy >= -80 && b.vy < a.vy - 150) {
        this.audio.jump(i === 1);
        this.particles.dust(b.x, b.y, 0, 4, '#fff1d2');
      } else if (b.onGround && !a.onGround && a.vy > 320) {
        const power = clamp(a.vy / 950, 0.1, 1);
        this.audio.land(power);
        this.particles.dust(b.x, b.y, 0, 5 + Math.round(power * 4), '#fff1d2');
      }
    }

    for (let i = 0; i < 2; i++) {
      const a = prev.cargo.ropes[i];
      const b = snap.cargo.ropes[i];
      if (!a && b) this.audio.grab();
      else if (a && !b && !snap.cargo.broken && !snap.cargo.hooked) this.audio.release();
    }

    if ((prev.gateTarget > 0.5) !== (snap.gateTarget > 0.5)) this.audio.gate(snap.gateTarget > 0.5);

    if (!prev.cargo.hooked && snap.cargo.hooked) {
      const hook = this.level.hook;
      this.audio.hookClang();
      if (hook) {
        this.particles.stars(hook.x, hook.y, 11, '#ffe36e');
        this.particles.ring(hook.x, hook.y, '#fff7e4', 12, 0.45);
      }
    } else if (prev.cargo.hooked && !snap.cargo.hooked) {
      this.audio.unhook();
    }

    const cx = (snap.cargo.lx + snap.cargo.rx) / 2;
    const cy = (snap.cargo.ly + snap.cargo.ry) / 2;

    const drop = prev.cargo.integrity - snap.cargo.integrity;
    if (drop > 0.6 && !snap.cargo.broken) {
      this.audio.crack(clamp(drop, 0.4, 8));
      if (drop >= 5) this.audio.impact(clamp(drop / 11, 0.12, 1));
      const count = clamp(Math.round(drop * 1.25) + 2, 2, 15);
      this.particles.crumbs(cx, cy, count, 190 + drop * 16);
    }

    if (snap.checkpoint > prev.checkpoint && snap.state === 'playing') {
      this.audio.checkpoint();
      this.particles.ring(cx, cy - 20, '#ffe36e', 14, 0.5);
      this.particles.stars(cx, cy - 40, 9, '#ffe36e');
    }

    if (prev.state !== snap.state) {
      if (snap.state === 'won') {
        this.audio.win();
        this.cameraShake = Math.min(1, this.cameraShake + 0.25);
        this.particles.confetti(snap.cameraX, 150);
        this.particles.stars(cx, cy - 50, 24, '#ffe36e');
        this.particles.stars(cx - 60, cy - 70, 10, '#ff8fa3');
        this.particles.stars(cx + 60, cy - 70, 10, '#7fe3ff');
      } else if (snap.state === 'lost') {
        this.audio.impact(1);
        this.audio.crack(12);
        this.audio.lose();
        this.cameraShake = 1;
        this.damageFlash = 0.6;
        this.particles.crumbs(cx, cy, 54, 640);
        this.particles.crumbs(cx, cy - 10, 22, 430, ['#fff7e4', '#ff7ba0', '#ffd35a']);
        this.particles.stars(cx, cy - 20, 14, '#ffe36e');
        this.particles.ring(cx, cy, '#fff7e4', 20, 0.7);
      } else if (snap.state === 'playing') {
        this.audio.uiClick();
      }
    }
  }

  /** Сбросить онлайн-вид (например, при выходе из комнаты). */
  resetNetView(): void {
    this.netSnap = null;
    this.netFrom = {
      p1x: 0,
      p1y: 0,
      p2x: 0,
      p2y: 0,
      lx: 0,
      ly: 0,
      rx: 0,
      ry: 0,
      angle: 0,
      gate: 0,
      cameraX: 0,
      plate0: 0,
      plate1: 0,
    };
    this.netElapsed = 0;
    this.netLastAt = 0;
  }

  // ───────────────────────── Снимки для UI и отладки ─────────────────────────

  getHudSnapshot(): HudSnapshot {
    const integrity = Math.max(0, this.cargo.integrity);
    let note = INTEGRITY_NOTES[INTEGRITY_NOTES.length - 1]!.text;
    if (!this.cargo.broken) {
      note = INTEGRITY_NOTES.find((n) => integrity >= n.min)?.text ?? note;
    }
    return {
      levelIndex: this.levelIndex,
      levelCount: this.levels.length,
      levelName: this.level.name,
      integrity,
      integrityNote: note,
      time: this.time,
      checkpoint: this.checkpointIndex,
      stageCount: this.level.checkpoints.length,
      state: this.state,
      reason: this.failReason,
      soundEnabled: this.audio.enabled,
    };
  }

  getTimeText(): string {
    return formatClock(this.time);
  }

  getWinRating(): string {
    const integrity = this.cargo.integrity;
    if (integrity >= 85) return 'Кондитеры в восторге: «Наполеон» доехал как с витрины!';
    if (integrity >= 60) return 'Почти идеально: торт слегка помят, но точно съедобен.';
    if (integrity >= 40) return 'Съедобно! В ресторане сказали бы: «Авторская подача».';
    if (integrity >= 20) return 'Доставлено на честном слове. Главное — доставлено!';
    return 'Это не торт, а современное искусство. Но финиш есть финиш!';
  }

  getPlayerSnapshot(index: number): PlayerSnapshot {
    const p = this.players[index]!;
    return {
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      onGround: p.onGround,
      holding: p.holding,
      gripSlot: p.gripSlot,
      gripStrength: p.gripStrength,
      mood: p.mood,
    };
  }

  getCargoSnapshot(): CargoSnapshot {
    const c = this.cargo.center;
    return {
      x: c.x,
      y: c.y,
      vx: (this.cargo.left.vx + this.cargo.right.vx) / 2,
      vy: (this.cargo.left.vy + this.cargo.right.vy) / 2,
      angle: this.cargo.angle,
      integrity: this.cargo.integrity,
      onGround: this.cargo.onGround,
      hooked: this.cargo.hooked,
      broken: this.cargo.broken,
      heldBy: [this.cargo.ropes[0] != null, this.cargo.ropes[1] != null],
      integrityShake: this.cargo.shake,
    };
  }

  /** Полное состояние для автотестов и отладки из консоли. */
  getDebugState(): Record<string, unknown> {
    return {
      state: this.state,
      levelIndex: this.levelIndex,
      levelId: this.level.id,
      levelName: this.level.name,
      levelCount: this.levels.length,
      hasNextLevel: this.hasNextLevel(),
      stars: this.getWinStars(),
      time: this.time,
      timeText: this.getTimeText(),
      cameraX: this.cameraX,
      checkpointIndex: this.checkpointIndex,
      stageCount: this.level.checkpoints.length,
      integrity: this.cargo.integrity,
      ropeLoad: [this.cargo.lastLoad[0], this.cargo.lastLoad[1]],
      ropeStretch: [this.cargo.lastStretch[0], this.cargo.lastStretch[1]],
      recentDamage: this.damageLog.slice(-14),
      cargo: this.getCargoSnapshot(),
      p1: this.getPlayerSnapshot(0),
      p2: this.getPlayerSnapshot(1),
      gate: {
        open: this.gate.open,
        target: this.gate.target,
        pressedA: this.plateState[0]!.pressed,
        pressedB: this.plateState[1]!.pressed,
      },
      failReason: this.failReason,
      toast: this.toastTime > 0 ? this.toastText : '',
    };
  }

  /**
   * Отладочный помощник: перенести участников в заданную точку.
   * Используется автотестами для проверки отдельных механик без долгого пути.
   */
  debugPlace(opts: DebugPlaceOptions): void {
    for (const p of this.players) {
      p.releaseGripState();
    }
    this.cargo.ropes[0] = null;
    this.cargo.ropes[1] = null;

    if (opts.p1) this.players[0].resetAt(opts.p1[0], opts.p1[1]);
    if (opts.p2) this.players[1].resetAt(opts.p2[0], opts.p2[1]);
    if (opts.cargo) {
      const integrity = opts.integrity ?? this.cargo.integrity;
      this.cargo.reset(opts.cargo[0], opts.cargo[1], integrity);
      this.cameraX = clamp(opts.cargo[0] - VIEW_W / 2 + 70, 0, this.level.width - VIEW_W);
    } else if (opts.integrity != null) {
      this.cargo.integrity = clamp(opts.integrity, 0.1, CARGO.maxIntegrity);
    }
    this.cameraShake = 0;
    this.gate.open = 0;
    this.gate.target = 0;
    for (const plate of this.plateState) {
      plate.pressed = false;
      plate.amount = 0;
    }
    this.wasAnyPlate = false;
  }

  debugSetIntegrity(value: number): void {
    this.cargo.integrity = clamp(value, 0.1, CARGO.maxIntegrity);
    this.bandLevel = 0;
  }
}
