import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { CourseProgress } from './progress';
import type { GameState, Mood } from './types';

/**
 * Сетевой слой онлайн-режима.
 *
 * Комнаты живут в публичных Broadcast-каналах Supabase Realtime: имя канала —
 * `napoleon:<код комнаты>`, сообщения — JSON-объекты `{ f: отправитель, d: сообщение }`.
 * Регистрация игрокам не нужна: браузер подключается по публичному anon-ключу.
 * Хост (создатель комнаты) считает физику и рассылает снимки состояния,
 * гость отправляет только состояние клавиш и просьбы (рестарт, выбор уровня).
 */

export type NetRole = 'host' | 'guest';

export type NetStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'unconfigured';

export interface GuestKeys {
  /** Влево / вправо. */
  l: boolean;
  r: boolean;
  /** Прыжок удерживается. */
  j: boolean;
  /** Взяться / отпустить — короткое нажатие. */
  g: boolean;
  /** Крюк — короткое нажатие. */
  h: boolean;
}

export interface NetPlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 1 | -1;
  holding: boolean;
  gripSlot: -1 | 0 | 1;
  gripStrength: number;
  ropeLoad: number;
  mood: Mood;
  moodTimer: number;
  bubble: string;
  bubbleTime: number;
  bubbleKind: 'normal' | 'alert' | 'joy' | 'sad';
}

export interface NetCargoState {
  lx: number;
  ly: number;
  lvx: number;
  lvy: number;
  rx: number;
  ry: number;
  rvx: number;
  rvy: number;
  angle: number;
  angularVel: number;
  integrity: number;
  broken: boolean;
  breakTime: number;
  hooked: boolean;
  shake: number;
  hitFlash: number;
  ropes: [boolean, boolean];
  stretch: [number, number];
  load: [number, number];
}

export interface NetSnapshot {
  v: 1;
  level: number;
  state: GameState;
  time: number;
  worldTime: number;
  checkpoint: number;
  gateOpen: number;
  gateTarget: number;
  plates: Array<{ pressed: boolean; amount: number }>;
  cameraX: number;
  cameraShake: number;
  damageFlash: number;
  toast: string;
  toastTime: number;
  failReason: string;
  p1: NetPlayerState;
  p2: NetPlayerState;
  cargo: NetCargoState;
}

export type NetMsg =
  | { t: 'join' }
  | {
      t: 'welcome';
      to: string;
      hostId: string;
      progress: CourseProgress;
      levelIndex: number;
      inGame: boolean;
      snapshot: NetSnapshot | null;
    }
  | { t: 'full'; to: string }
  | { t: 'closed' }
  | { t: 'bye' }
  | { t: 'hostaway' }
  | { t: 'lobby'; levelIndex: number; progress: CourseProgress; inGame: boolean }
  | { t: 'progress'; progress: CourseProgress; unlockedNext: string | null; levelIndex: number }
  | { t: 'select'; levelIndex: number }
  | { t: 'next' }
  | { t: 'restart' }
  | { t: 'in'; seq: number; k: GuestKeys }
  | { t: 'snap'; s: NetSnapshot }
  | { t: 'hb' };

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Код комнаты: 8 символов без похожих 0/O/1/I. */
export function makeRoomCode(length = 8): string {
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  let out = '';
  for (let i = 0; i < length; i++) out += ROOM_ALPHABET[values[i]! % ROOM_ALPHABET.length];
  return out;
}

export function normalizeRoomCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return null;
  return code;
}

export function makeClientId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildInviteUrl(code: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
}

function envValue(key: string): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env[key] ?? '').trim();
}

export function supabaseConfig(): { url: string; anonKey: string } {
  // Принимаем и базовый адрес проекта, и REST-адрес вида https://xxx.supabase.co/rest/v1/.
  const url = envValue('VITE_SUPABASE_URL')
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '')
    .replace(/\/+$/, '');
  return { url, anonKey: envValue('VITE_SUPABASE_ANON_KEY') };
}

export function onlineConfigured(): boolean {
  const { url, anonKey } = supabaseConfig();
  return /^https:\/\/[^\s]+$/i.test(url) && anonKey.length > 20;
}

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (!onlineConfigured()) return null;
  if (client) return client;
  const { url, anonKey } = supabaseConfig();
  client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 30 } },
  });
  return client;
}

export interface NetTransportOptions {
  room: string;
  clientId: string;
  onMessage: (msg: NetMsg, from: string) => void;
  onStatus: (status: NetStatus) => void;
}

/**
 * Одно подключение к комнате: подписка на Broadcast-канал Supabase, отправка,
 * переподключение с нарастающей паузой. Само соединение WebSocket держит
 * supabase-js; при обрыве канал пересоздаётся заново.
 */
export class NetTransport {
  private channel: RealtimeChannel | null = null;
  private status: NetStatus = 'idle';
  private stopped = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly opts: NetTransportOptions;

  constructor(opts: NetTransportOptions) {
    this.opts = opts;
  }

  getStatus(): NetStatus {
    return this.status;
  }

  get connected(): boolean {
    return this.status === 'connected';
  }

  connect(): void {
    this.stopped = false;
    this.attempt = 0;
    this.open();
  }

  private setStatus(status: NetStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.opts.onStatus(status);
  }

  private teardown(): void {
    const old = this.channel;
    this.channel = null;
    if (!old) return;
    try {
      if (client) void client.removeChannel(old);
    } catch {
      // Канал уже закрыт — ничего страшного.
    }
  }

  private open(): void {
    if (this.stopped) return;
    const supabase = getClient();
    if (!supabase) {
      this.setStatus('unconfigured');
      return;
    }
    this.teardown();
    this.setStatus(this.attempt === 0 ? 'connecting' : 'disconnected');

    const room = this.opts.room;
    const channel = supabase.channel(`napoleon:${room}`, {
      config: { broadcast: { self: false, ack: false } },
    });
    this.channel = channel;

    channel.on('broadcast', { event: 'msg' }, (payload: { payload?: unknown }) => {
      if (this.stopped || this.channel !== channel) return;
      const raw = payload?.payload as { f?: unknown; d?: unknown } | undefined;
      if (!raw || typeof raw.f !== 'string' || raw.f === this.opts.clientId) return;
      const msg = raw.d as NetMsg | undefined;
      if (!msg || typeof msg !== 'object' || typeof (msg as { t?: unknown }).t !== 'string') return;
      this.opts.onMessage(msg, raw.f);
    });

    channel.subscribe((status: string) => {
      if (this.stopped || this.channel !== channel) return;
      if (status === 'SUBSCRIBED') {
        this.attempt = 0;
        this.setStatus('connected');
        return;
      }
      if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.setStatus('disconnected');
        this.scheduleReopen();
      }
    });
  }

  private scheduleReopen(): void {
    if (this.stopped || this.retryTimer !== undefined) return;
    const delay = Math.min(6000, 700 * 2 ** Math.min(this.attempt++, 3)) * (0.75 + Math.random() * 0.5);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.open();
    }, delay);
  }

  /** Попытаться переподключиться прямо сейчас (кнопка «Переподключиться»). */
  reconnectNow(): void {
    if (this.stopped) return;
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    this.attempt = 0;
    this.open();
  }

  send(msg: NetMsg): boolean {
    const channel = this.channel;
    if (!channel || this.status !== 'connected') return false;
    try {
      const result = channel.send({
        type: 'broadcast',
        event: 'msg',
        payload: { f: this.opts.clientId, d: msg },
      });
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        void (result as Promise<unknown>).catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  close(): void {
    this.stopped = true;
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    this.teardown();
    this.status = 'idle';
  }
}

// ───────────────────────── Проверка входящих снимков ─────────────────────────

function isNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPlayerState(value: unknown): value is NetPlayerState {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    isNum(p.x) &&
    isNum(p.y) &&
    isNum(p.vx) &&
    isNum(p.vy) &&
    typeof p.onGround === 'boolean' &&
    (p.facing === 1 || p.facing === -1) &&
    typeof p.holding === 'boolean' &&
    (p.gripSlot === -1 || p.gripSlot === 0 || p.gripSlot === 1) &&
    isNum(p.gripStrength) &&
    isNum(p.ropeLoad) &&
    typeof p.mood === 'string' &&
    isNum(p.moodTimer) &&
    typeof p.bubble === 'string' &&
    isNum(p.bubbleTime) &&
    typeof p.bubbleKind === 'string'
  );
}

function isCargoState(value: unknown): value is NetCargoState {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  const nums = ['lx', 'ly', 'lvx', 'lvy', 'rx', 'ry', 'rvx', 'rvy', 'angle', 'angularVel', 'integrity', 'breakTime', 'shake', 'hitFlash'];
  return (
    nums.every((k) => isNum(c[k])) &&
    typeof c.broken === 'boolean' &&
    typeof c.hooked === 'boolean' &&
    Array.isArray(c.ropes) &&
    c.ropes.length === 2 &&
    c.ropes.every((v) => typeof v === 'boolean') &&
    Array.isArray(c.stretch) &&
    c.stretch.length === 2 &&
    c.stretch.every(isNum) &&
    Array.isArray(c.load) &&
    c.load.length === 2 &&
    c.load.every(isNum)
  );
}

export function isNetSnapshot(value: unknown): value is NetSnapshot {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  if (s.v !== 1) return false;
  if (!['menu', 'playing', 'won', 'lost'].includes(String(s.state))) return false;
  const nums = ['level', 'time', 'worldTime', 'checkpoint', 'gateOpen', 'gateTarget', 'cameraX', 'cameraShake', 'damageFlash', 'toastTime'];
  if (!nums.every((k) => isNum(s[k]))) return false;
  if (typeof s.toast !== 'string' || typeof s.failReason !== 'string') return false;
  if (!Array.isArray(s.plates) || s.plates.length > 4) return false;
  for (const plate of s.plates) {
    if (!plate || typeof plate !== 'object') return false;
    const p = plate as Record<string, unknown>;
    if (typeof p.pressed !== 'boolean' || !isNum(p.amount)) return false;
  }
  return isPlayerState(s.p1) && isPlayerState(s.p2) && isCargoState(s.cargo);
}

export function isKeyState(value: unknown): value is GuestKeys {
  if (!value || typeof value !== 'object') return false;
  const k = value as Record<string, unknown>;
  return ['l', 'r', 'j', 'g', 'h'].every((key) => typeof k[key] === 'boolean');
}
