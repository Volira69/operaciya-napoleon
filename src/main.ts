import './style.css';
import { CARGO, FIXED_DT } from './game/constants';
import { Game, type DebugPlaceOptions } from './game/game';
import { Input } from './game/input';
import { Renderer } from './game/render';
import { emptyControls, type Controls } from './game/types';
import {
  clearProgress,
  emptyProgress,
  highestUnlockedIndex,
  isLevelUnlocked,
  loadProgress,
  MAX_STARS_PER_LEVEL,
  mergeProgress,
  recordLevelResult,
  sanitizeProgress,
  saveProgress,
  totalStars,
  type CourseProgress,
} from './game/progress';
import {
  buildInviteUrl,
  isKeyState,
  isNetSnapshot,
  makeClientId,
  makeRoomCode,
  NetTransport,
  normalizeRoomCode,
  onlineConfigured,
  type GuestKeys,
  type NetMsg,
  type NetRole,
  type NetSnapshot,
  type NetStatus,
} from './game/net';

type OverlayKey = 'menu' | 'won' | 'lost' | 'map' | 'room' | 'net';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Не найден элемент #${id}`);
  return node as T;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

const stage = el<HTMLElement>('stage');
const canvas = el<HTMLCanvasElement>('game');
const hudIntegrity = el<HTMLElement>('integrity-value');
const hudIntegrityCard = document.querySelector<HTMLElement>('.hud-integrity')!;
const hudIntegrityBar = el<HTMLElement>('integrity-bar');
const hudIntegrityFill = el<HTMLElement>('integrity-fill');
const hudIntegrityNote = el<HTMLElement>('integrity-note');
const hudTimer = el<HTMLElement>('timer');
const hudStage = el<HTMLElement>('stage-count');
const hudLevel = el<HTMLElement>('hud-level');
const soundBtn = el<HTMLButtonElement>('sound-btn');
const restartBtn = el<HTMLButtonElement>('restart-btn');
const toast = el<HTMLElement>('toast');

const startBtn = el<HTMLButtonElement>('start-btn');
const modeOnlineBtn = el<HTMLButtonElement>('mode-online-btn');
const menuMapBtn = el<HTMLButtonElement>('menu-map-btn');
const menuCurrent = el<HTMLElement>('menu-current');

const winBtn = el<HTMLButtonElement>('win-btn');
const winNextBtn = el<HTMLButtonElement>('win-next-btn');
const winMapBtn = el<HTMLButtonElement>('win-map-btn');
const winRating = el<HTMLElement>('win-rating');
const winTime = el<HTMLElement>('win-time');
const winIntegrity = el<HTMLElement>('win-integrity');
const winStage = el<HTMLElement>('win-stage');
const winStars = el<HTMLElement>('win-stars');
const winLevel = el<HTMLElement>('win-level');
const winUnlock = el<HTMLElement>('win-unlock');
const winOnlineNote = el<HTMLElement>('win-online-note');

const loseBtn = el<HTMLButtonElement>('lose-btn');
const loseMapBtn = el<HTMLButtonElement>('lose-map-btn');
const loseReason = el<HTMLElement>('lose-reason');
const loseTime = el<HTMLElement>('lose-time');
const loseStage = el<HTMLElement>('lose-stage');
const loseLevel = el<HTMLElement>('lose-level');
const loseOnlineNote = el<HTMLElement>('lose-online-note');

const mapGrid = el<HTMLElement>('map-grid');
const mapTotal = el<HTMLElement>('map-total');
const mapCloseBtn = el<HTMLButtonElement>('map-close-btn');
const mapResetBtn = el<HTMLButtonElement>('map-reset-btn');
const mapLead = el<HTMLElement>('map-lead');
const mapNote = el<HTMLElement>('map-note');

// Онлайн-комната.
const roomEyebrow = el<HTMLElement>('room-eyebrow');
const roomTitle = el<HTMLElement>('room-title');
const roomLead = el<HTMLElement>('room-lead');
const roomConn = el<HTMLElement>('room-conn');
const roomConnText = el<HTMLElement>('room-conn-text');
const roomInvite = el<HTMLElement>('room-invite');
const roomLinkInput = el<HTMLInputElement>('room-link');
const roomCopyBtn = el<HTMLButtonElement>('room-copy-btn');
const roomCopyHint = el<HTMLElement>('room-copy-hint');
const roomStatus = document.querySelector<HTMLElement>('.room-status')!;
const roomStatusText = el<HTMLElement>('room-status-text');
const roomLevelName = el<HTMLElement>('room-level-name');
const roomRoles = el<HTMLElement>('room-roles');
const roomMapBtn = el<HTMLButtonElement>('room-map-btn');
const roomStartBtn = el<HTMLButtonElement>('room-start-btn');
const roomNewBtn = el<HTMLButtonElement>('room-new-btn');
const roomLeaveBtn = el<HTMLButtonElement>('room-leave-btn');

// Оверлей проблем со связью.
const netTitle = el<HTMLElement>('net-title');
const netLead = el<HTMLElement>('net-lead');
const netSpinner = el<HTMLElement>('net-spinner');
const netNote = el<HTMLElement>('net-note');
const netRetryBtn = el<HTMLButtonElement>('net-retry-btn');
const netNewBtn = el<HTMLButtonElement>('net-new-btn');
const netLeaveBtn = el<HTMLButtonElement>('net-leave-btn');

const overlays: Record<OverlayKey, HTMLElement> = {
  menu: el<HTMLElement>('overlay-menu'),
  won: el<HTMLElement>('overlay-win'),
  lost: el<HTMLElement>('overlay-lose'),
  map: el<HTMLElement>('overlay-map'),
  room: el<HTMLElement>('overlay-room'),
  net: el<HTMLElement>('overlay-net'),
};
const overlayKeys = Object.keys(overlays) as OverlayKey[];

const game = new Game();
const renderer = new Renderer(canvas);
const input = new Input();

let progress: CourseProgress = loadProgress();
let selectedIndex = highestUnlockedIndex(game.levels, progress);
let mapOpen = false;
/** Результат текущего забега уже записан в прогресс. */
let winRecorded = false;
let resetArmed = false;
let resetDisarmId = 0;

input.onFirstGesture = () => {
  game.audio.unlock();
};

// ───────────────────────── Онлайн-состояние ─────────────────────────

const SNAP_INTERVAL_MS = 1000 / 12;
const HB_INTERVAL_MS = 650;
const PEER_TIMEOUT_MS = 3200;
const JOIN_INTERVAL_MS = 1000;
const LOBBY_INTERVAL_MS = 1500;
const INPUT_INTERVAL_MS = 66;
const HOST_GONE_MS = 12000;
const DEFAULT_COPY_HINT =
  'Коды вводить не нужно, регистрация не нужна. Друг просто открывает ссылку.';

interface SavedSession {
  role: NetRole;
  clientId: string;
}

interface NetOverlayState {
  mode: 'unconfigured' | 'closed' | 'full' | 'reconnect' | 'host-gone' | 'wait-guest';
  title: string;
  lead: string;
  note: string;
  retry: boolean;
}

let onlineActive = false;
let netRole: NetRole | null = null;
let netRoom: string | null = null;
let netClientId: string | null = null;
let transport: NetTransport | null = null;
let netStatus: NetStatus = 'idle';
/** Собеседник: у хоста — id гостя, у гостя — id хоста. */
let peerId: string | null = null;
let peerOnline = false;
let peerLastSeen = 0;
/** Гость вышел сам (хост показывает «Игрок 2 вышел»). */
let peerGone = false;
/** Хост прислал welcome в этом подключении гостя. */
let welcomed = false;
let closedByHost = false;
let roomFull = false;
let hostInGame = false;
/** Прогресс комнаты: у хоста совпадает с его прогрессом, у гостя приходит от хоста. */
let onlineProgress: CourseProgress = emptyProgress();
let roomLevel = 0;
/** Имя открытого уровня из сообщения progress хоста; undefined — ещё не приходило. */
let onlineUnlockedNext: string | null | undefined = undefined;

let lastHbAt = 0;
let lastSnapAt = 0;
let lastLobbyAt = 0;
let lastJoinAt = 0;
let lastGuestInputAt = 0;
let guestSeq = 0;
let guestMusicOn = false;

const emptyKeys = (): GuestKeys => ({ l: false, r: false, j: false, g: false, h: false });
let remote: GuestKeys = emptyKeys();
let lastSentKeys: GuestKeys = emptyKeys();
let remoteEdges = { jump: false, grab: false, hook: false };

let copyHintTimer = 0;
let lastNetOverlayKey = '';
let lastOverlay: OverlayKey | null | undefined = undefined;
let lastToast = '';

// ───────────────────────── Звёзды и карта ─────────────────────────

const STAR_PATH =
  'M12 2.6l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.7l-5.9 3.07 1.13-6.57L2.45 9.54l6.6-.96z';

function starSvg(filled: boolean): string {
  return `<svg class="star${filled ? ' is-filled' : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${STAR_PATH}"/></svg>`;
}

function starsMarkup(stars: number, total = MAX_STARS_PER_LEVEL): string {
  let html = '';
  for (let i = 0; i < total; i++) html += starSvg(i < stars);
  return html;
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function themeKey(levelId: string): 'sweet' | 'cherry' | 'moon' {
  if (levelId === 'cherry-trail') return 'cherry';
  if (levelId === 'moon-glaze') return 'moon';
  return 'sweet';
}

function mapProgress(): CourseProgress {
  return onlineActive ? onlineProgress : progress;
}

function renderMap(): void {
  const mp = mapProgress();
  mapGrid.innerHTML = game.levels
    .map((level, index) => {
      const unlocked = isLevelUnlocked(game.levels, mp, index);
      const result = mp[level.id];
      const stars = result?.stars ?? 0;
      const diff = starsMarkup(level.difficulty);
      const best = result
        ? `Лучший результат: ${Math.round(result.bestIntegrity)}% · ${formatTime(result.bestTime)}`
        : unlocked
          ? 'Ещё не пройден'
          : 'Пройдите предыдущий уровень';
      const screenLabel = unlocked
        ? result
          ? `Пройден, ${stars} из ${MAX_STARS_PER_LEVEL} звёзд`
          : 'Доступен, ещё не пройден'
        : 'Закрыт';
      const status = unlocked
        ? `<span class="level-status${result ? ' is-done' : ''}">${result ? 'Пройден' : 'Новый'}</span>`
        : `<span class="level-status level-lock"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/></svg>Закрыт</span>`;
      const cta = onlineActive ? (unlocked ? 'Выбрать' : 'Закрыто') : unlocked ? 'Играть' : 'Закрыто';
      return `
        <button
          class="level-card theme-${themeKey(level.id)} ${unlocked ? 'is-unlocked' : 'is-locked'}"
          type="button"
          data-level="${index}"
          ${unlocked ? '' : 'disabled aria-disabled="true"'}
          aria-label="Уровень ${index + 1}: ${level.name}. ${screenLabel}"
        >
          <span class="level-cover" aria-hidden="true">
            <span class="level-orb"></span>
            <span class="level-hill level-hill-a"></span>
            <span class="level-hill level-hill-b"></span>
            <span class="level-index">0${index + 1}</span>
            ${status}
          </span>
          <span class="level-body">
            <span class="level-top">
              <span class="level-num">Уровень ${index + 1}</span>
              <span class="level-diff" role="img" aria-label="Сложность ${level.difficulty} из 3">${diff}</span>
            </span>
            <strong class="level-name">${level.name}</strong>
            <span class="level-tagline">${level.tagline}</span>
            <span class="stars level-stars" role="img" aria-label="${stars} из ${MAX_STARS_PER_LEVEL} звёзд">${starsMarkup(stars)}</span>
            <span class="level-best">${best}</span>
            <span class="level-cta">${cta}</span>
          </span>
        </button>`;
    })
    .join('');

  const total = totalStars(game.levels, mp);
  const max = game.levels.length * MAX_STARS_PER_LEVEL;
  mapTotal.innerHTML = `${starSvg(true)}<span>${total} / ${max}</span>`;
  mapTotal.setAttribute('aria-label', `Собрано ${total} из ${max} звёзд`);
}

function updateMenuInfo(): void {
  const idx = Math.min(selectedIndex, game.levels.length - 1);
  const level = game.levels[idx]!;
  const stars = progress[level.id]?.stars ?? 0;
  const starText = stars > 0 ? ` · звёзд: ${stars} из ${MAX_STARS_PER_LEVEL}` : '';
  menuCurrent.textContent = `Сейчас: уровень ${idx + 1} из ${game.levels.length} · ${level.name}${starText}`;
}

function disarmReset(): void {
  resetArmed = false;
  window.clearTimeout(resetDisarmId);
  mapResetBtn.textContent = 'Сбросить прогресс';
  mapResetBtn.classList.remove('is-danger');
  mapResetBtn.setAttribute('aria-pressed', 'false');
}

function updateMapModeUi(): void {
  mapResetBtn.hidden = onlineActive;
  mapCloseBtn.innerHTML = onlineActive ? 'Назад <kbd>Esc</kbd>' : 'В меню <kbd>Esc</kbd>';
  if (onlineActive) {
    setText(
      mapLead,
      netRole === 'host'
        ? 'Онлайн-комната: выберите открытый уровень для игры с другом. Прогресс общий — от создателя комнаты.'
        : 'Онлайн-комната: открытые уровни и звёзды берутся из прогресса создателя комнаты. Выберите уровень — он предложит его хозяину.',
    );
    setText(
      mapNote,
      'Следующий уровень открывается после первого прохождения предыдущего. Сброс прогресса в онлайн-комнате недоступен.',
    );
  } else {
    setText(
      mapLead,
      'Проходите уровни по порядку и собирайте звёзды. Следующий уровень открывается после первого прохождения предыдущего.',
    );
    setText(
      mapNote,
      'Лучший результат каждого уровня сохраняется в браузере. Сброс прогресса закрывает второй и третий уровни заново.',
    );
  }
}

function openMap(): void {
  if (onlineActive) {
    if (netRole === 'host') {
      onlineProgress = progress;
      if (game.state !== 'menu') {
        game.showMenu();
        winRecorded = false;
        onlineUnlockedNext = undefined;
      }
      sendLobby(false);
    }
    // Гость смотрит карту поверх текущего экрана: состояние игры не сбрасываем.
  } else {
    game.showMenu();
  }
  mapOpen = true;
  disarmReset();
  updateMapModeUi();
  renderMap();
  updateMenuInfo();
}

function closeMap(): void {
  if (!mapOpen) return;
  mapOpen = false;
  disarmReset();
}

// ───────────────────────── Онлайн: служебные функции ─────────────────────────

function sessionKey(code: string): string {
  return `napoleon-room:${code}`;
}

function saveSession(code: string, role: NetRole, clientId: string): void {
  try {
    sessionStorage.setItem(sessionKey(code), JSON.stringify({ role, clientId }));
  } catch {
    // Приватный режим: сессия живёт до перезагрузки.
  }
}

function loadSession(code: string): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(sessionKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if ((parsed.role === 'host' || parsed.role === 'guest') && typeof parsed.clientId === 'string' && parsed.clientId.length >= 8) {
      return { role: parsed.role, clientId: parsed.clientId };
    }
  } catch {
    // Битые данные сессии — просто войдём как гость.
  }
  return null;
}

function clearSession(code: string): void {
  try {
    sessionStorage.removeItem(sessionKey(code));
  } catch {
    // Нечего очищать.
  }
}

function setRoomUrl(code: string | null): void {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (code) url.searchParams.set('room', code);
  window.history.replaceState(null, '', url.toString());
}

function clampLevel(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(game.levels.length - 1, Math.floor(index)));
}

function resetTransportOnly(): void {
  if (transport) {
    transport.close();
    transport = null;
  }
  lastHbAt = 0;
  lastSnapAt = 0;
  lastLobbyAt = 0;
  lastJoinAt = 0;
  lastGuestInputAt = 0;
  guestSeq = 0;
  remote = emptyKeys();
  lastSentKeys = emptyKeys();
  remoteEdges = { jump: false, grab: false, hook: false };
  guestMusicOn = false;
  netStatus = 'idle';
  lastNetOverlayKey = '';
}

function setupRoom(role: NetRole, code: string, clientId: string): void {
  resetTransportOnly();
  onlineActive = true;
  netRole = role;
  netRoom = code;
  netClientId = clientId;
  peerId = null;
  peerOnline = false;
  peerGone = false;
  peerLastSeen = 0;
  welcomed = false;
  closedByHost = false;
  roomFull = false;
  hostInGame = false;
  onlineUnlockedNext = undefined;
  mapOpen = false;
  winRecorded = false;
  disarmReset();
  if (role === 'host') {
    onlineProgress = progress;
    roomLevel = isLevelUnlocked(game.levels, onlineProgress, selectedIndex)
      ? selectedIndex
      : highestUnlockedIndex(game.levels, onlineProgress);
    selectedIndex = roomLevel;
  } else {
    onlineProgress = emptyProgress();
    roomLevel = 0;
  }
  game.showMenu();
  game.resetNetView();
  game.audio.setMusicActive(false);
  saveSession(code, role, clientId);
  setRoomUrl(code);
  copyHintTimer = 0;
  roomCopyHint.textContent = DEFAULT_COPY_HINT;
  roomCopyHint.classList.remove('is-ok');
  transport = new NetTransport({
    room: code,
    clientId,
    onStatus: handleNetStatus,
    onMessage: handleNetMessage,
  });
  transport.connect();
  lastOverlay = undefined;
  updateRoomUi();
}

function createHostRoom(): void {
  if (onlineActive && netRoom) clearSession(netRoom);
  selectedIndex = clampLevel(selectedIndex);
  if (!isLevelUnlocked(game.levels, progress, selectedIndex)) {
    selectedIndex = highestUnlockedIndex(game.levels, progress);
  }
  setupRoom('host', makeRoomCode(), makeClientId());
  applyRoomUrl();
}

function enterGuestRoom(code: string, clientId?: string): void {
  setupRoom('guest', code, clientId ?? makeClientId());
  updateRoomUi();
}

function applyRoomUrl(): void {
  if (onlineActive && netRoom) setRoomUrl(netRoom);
}

function finishLeaveRoom(): void {
  if (!onlineActive) return;
  const room = netRoom;
  resetTransportOnly();
  if (room) clearSession(room);
  onlineActive = false;
  netRole = null;
  netRoom = null;
  netClientId = null;
  peerId = null;
  peerOnline = false;
  peerGone = false;
  welcomed = false;
  closedByHost = false;
  roomFull = false;
  hostInGame = false;
  onlineUnlockedNext = undefined;
  onlineProgress = emptyProgress();
  mapOpen = false;
  winRecorded = false;
  disarmReset();
  setRoomUrl(null);
  game.resetNetView();
  game.showMenu();
  game.audio.setMusicActive(false);
  selectedIndex = highestUnlockedIndex(game.levels, progress);
  updateMenuInfo();
  lastNetOverlayKey = '';
  lastOverlay = undefined;
}

/** Выйти из комнаты: хост рассылает «closed», гость — «bye». Даём сообщению уйти. */
function leaveRoom(notifyOthers: boolean): void {
  if (!onlineActive) return;
  const role = netRole;
  const room = netRoom;
  if (transport) {
    if (role === 'host') {
      if (notifyOthers) transport.send({ t: 'closed' });
    } else {
      transport.send({ t: 'bye' });
    }
  }
  if (role === 'host' || room) {
    window.setTimeout(() => {
      if (onlineActive && netRole === role && netRoom === room) finishLeaveRoom();
    }, 120);
  }
}

/** Заменить текущую комнату новой (роль всегда становится хостом). */
function replaceRoomWithNew(): void {
  if (onlineActive && transport) {
    transport.send(netRole === 'host' ? { t: 'closed' } : { t: 'bye' });
    if (netRoom) clearSession(netRoom);
    window.setTimeout(() => {
      createHostRoom();
    }, 120);
  } else {
    createHostRoom();
  }
}

function mergeLocalWithOnline(): void {
  const merged = mergeProgress(game.levels, progress, onlineProgress);
  if (JSON.stringify(merged) !== JSON.stringify(progress)) {
    progress = merged;
    saveProgress(progress);
  }
}

function sendJoin(): void {
  if (!onlineActive || netRole !== 'guest' || !transport) return;
  lastJoinAt = performance.now();
  transport.send({ t: 'join' });
}

function sendLobby(inGame: boolean): void {
  if (!onlineActive || netRole !== 'host' || !transport) return;
  hostInGame = inGame;
  onlineProgress = progress;
  lastLobbyAt = performance.now();
  transport.send({ t: 'lobby', levelIndex: roomLevel, progress: onlineProgress, inGame });
}

function sendSnapshotNow(): void {
  if (!onlineActive || netRole !== 'host' || !transport) return;
  if (game.state === 'menu') {
    sendLobby(false);
    return;
  }
  lastSnapAt = performance.now();
  transport.send({ t: 'snap', s: game.getNetSnapshot() });
}

function broadcastProgress(unlockedNext: string | null): void {
  if (!onlineActive || netRole !== 'host' || !transport) return;
  onlineProgress = progress;
  transport.send({ t: 'progress', progress: onlineProgress, unlockedNext, levelIndex: game.levelIndex });
}

function handleNetStatus(status: NetStatus): void {
  netStatus = status;
  if (!onlineActive) return;
  if (status === 'connected') {
    welcomed = false;
    lastJoinAt = 0;
    if (netRole === 'guest') {
      sendJoin();
    } else if (game.state === 'menu') {
      sendLobby(false);
    } else {
      sendSnapshotNow();
    }
  } else if (status === 'disconnected') {
    welcomed = false;
  }
  updateRoomUi();
}

/** Можно ли принять сообщение от этого гостя (слот свободен или это тот же гость). */
function guestSlotAvailable(from: string, now: number): boolean {
  if (!peerId || peerId === from) return true;
  if (!peerOnline) return true;
  return now - peerLastSeen >= PEER_TIMEOUT_MS;
}

function markGuestSeen(from: string, now: number): boolean {
  const wasOffline = !peerOnline || peerId !== from;
  peerId = from;
  peerLastSeen = now;
  peerGone = false;
  peerOnline = true;
  return wasOffline;
}

function handleNetMessage(msg: NetMsg, from: string): void {
  if (!onlineActive || !transport) return;
  const now = performance.now();
  if (netRole === 'host') handleHostMessage(msg, from, now);
  else handleGuestMessage(msg, from, now);
  updateRoomUi();
}

function handleHostMessage(msg: NetMsg, from: string, now: number): void {
  if (!transport || !netClientId) return;
  switch (msg.t) {
    case 'join': {
      if (!guestSlotAvailable(from, now)) {
        transport.send({ t: 'full', to: from });
        return;
      }
      markGuestSeen(from, now);
      transport.send({
        t: 'welcome',
        to: from,
        hostId: netClientId,
        progress: onlineProgress,
        levelIndex: roomLevel,
        inGame: game.state !== 'menu',
        snapshot: game.state !== 'menu' ? game.getNetSnapshot() : null,
      });
      updateRoomUi();
      return;
    }
    case 'hb': {
      if (!guestSlotAvailable(from, now)) return;
      const wasOffline = markGuestSeen(from, now);
      if (wasOffline) {
        if (game.state === 'menu') sendLobby(false);
        else sendSnapshotNow();
      }
      return;
    }
    case 'in': {
      if (!guestSlotAvailable(from, now)) return;
      if (!isKeyState(msg.k)) return;
      const wasOffline = markGuestSeen(from, now);
      const k = msg.k;
      if (k.j && !remote.j) remoteEdges.jump = true;
      if (k.g && !remote.g) remoteEdges.grab = true;
      if (k.h && !remote.h) remoteEdges.hook = true;
      remote = { ...k };
      if (k.g || k.h) {
        // Короткие нажатия не должны «залипать» до следующего heartbeat гостя.
        remote.g = false;
        remote.h = false;
      }
      if (wasOffline) {
        if (game.state === 'menu') sendLobby(false);
        else sendSnapshotNow();
      }
      return;
    }
    case 'bye': {
      if (from !== peerId) return;
      peerOnline = false;
      peerGone = true;
      peerLastSeen = 0;
      updateRoomUi();
      return;
    }
    case 'restart': {
      if (!guestSlotAvailable(from, now)) return;
      markGuestSeen(from, now);
      if (game.state === 'menu') return;
      hostRestart();
      return;
    }
    case 'next': {
      if (!guestSlotAvailable(from, now)) return;
      markGuestSeen(from, now);
      if (game.state !== 'won') return;
      winNextAction();
      return;
    }
    case 'select': {
      if (!guestSlotAvailable(from, now)) return;
      markGuestSeen(from, now);
      if (game.state === 'playing') return;
      const idx = Math.floor(msg.levelIndex);
      if (!Number.isFinite(idx) || idx < 0 || idx >= game.levels.length) return;
      onlineProgress = progress;
      if (!isLevelUnlocked(game.levels, onlineProgress, idx)) {
        sendLobby(game.state !== 'menu');
        return;
      }
      roomLevel = idx;
      selectedIndex = idx;
      if (game.state !== 'menu') {
        game.showMenu();
        winRecorded = false;
        onlineUnlockedNext = undefined;
      }
      if (mapOpen) closeMap();
      sendLobby(false);
      updateRoomUi();
      return;
    }
    default:
      return;
  }
}

function handleGuestMessage(msg: NetMsg, from: string, now: number): void {
  if (!transport || !netClientId) return;

  if (msg.t === 'full') {
    if (msg.to !== netClientId) return;
    if (peerId && from !== peerId) return;
    roomFull = true;
    welcomed = false;
    updateRoomUi();
    return;
  }
  if (msg.t === 'closed') {
    if (peerId && from !== peerId) return;
    closedByHost = true;
    peerOnline = false;
    welcomed = false;
    updateRoomUi();
    return;
  }
  if (msg.t === 'hostaway') {
    if (peerId && from !== peerId) return;
    peerId = peerId ?? from;
    peerLastSeen = 0;
    peerOnline = false;
    return;
  }

  // hostaway/closed/full обработаны; остальные сообщения — только от хоста.
  if (peerId && from !== peerId && msg.t !== 'welcome' && msg.t !== 'lobby') return;

  switch (msg.t) {
    case 'welcome': {
      if (msg.to !== netClientId) return;
      peerId = msg.hostId || from;
      welcomed = true;
      peerLastSeen = now;
      peerOnline = true;
      closedByHost = false;
      roomFull = false;
      onlineProgress = sanitizeProgress(game.levels, msg.progress);
      mergeLocalWithOnline();
      roomLevel = clampLevel(msg.levelIndex);
      selectedIndex = roomLevel;
      if (msg.inGame && msg.snapshot && isNetSnapshot(msg.snapshot)) {
        hostInGame = true;
        if (mapOpen) closeMap();
        if (msg.snapshot.state === 'playing' && game.state !== 'playing') onlineUnlockedNext = undefined;
        game.applyNetSnapshot(msg.snapshot, true);
      } else {
        hostInGame = false;
        if (game.state !== 'menu') {
          game.showMenu();
          winRecorded = false;
          onlineUnlockedNext = undefined;
        }
      }
      return;
    }
    case 'lobby': {
      if (!peerId) peerId = from;
      peerLastSeen = now;
      peerOnline = true;
      onlineProgress = sanitizeProgress(game.levels, msg.progress);
      mergeLocalWithOnline();
      roomLevel = clampLevel(msg.levelIndex);
      selectedIndex = roomLevel;
      hostInGame = Boolean(msg.inGame);
      if (!hostInGame && game.state !== 'menu') {
        game.showMenu();
        winRecorded = false;
        onlineUnlockedNext = undefined;
      }
      return;
    }
    case 'progress': {
      if (!peerId) peerId = from;
      peerLastSeen = now;
      peerOnline = true;
      onlineProgress = sanitizeProgress(game.levels, msg.progress);
      mergeLocalWithOnline();
      roomLevel = clampLevel(msg.levelIndex);
      selectedIndex = roomLevel;
      onlineUnlockedNext = typeof msg.unlockedNext === 'string' ? msg.unlockedNext : null;
      return;
    }
    case 'snap': {
      if (!peerId) peerId = from;
      peerLastSeen = now;
      peerOnline = true;
      if (!isNetSnapshot(msg.s) || msg.s.state === 'menu') return;
      hostInGame = true;
      if (mapOpen) closeMap();
      if (msg.s.state === 'playing' && game.state !== 'playing') onlineUnlockedNext = undefined;
      game.applyNetSnapshot(msg.s);
      return;
    }
    case 'hb': {
      if (!peerId) peerId = from;
      peerLastSeen = now;
      peerOnline = true;
      return;
    }
    default:
      return;
  }
}

function hostStartGame(): void {
  if (!onlineActive || netRole !== 'host' || !transport) return;
  if (!onlineConfigOk()) return;
  if (netStatus !== 'connected' || !peerOnline) return;
  if (game.state !== 'menu') return;
  onlineProgress = progress;
  if (!isLevelUnlocked(game.levels, onlineProgress, roomLevel)) {
    roomLevel = highestUnlockedIndex(game.levels, onlineProgress);
  }
  selectedIndex = roomLevel;
  winRecorded = false;
  mapOpen = false;
  onlineUnlockedNext = undefined;
  game.startLevel(roomLevel);
  sendLobby(true);
  sendSnapshotNow();
  updateRoomUi();
}

function onlineConfigOk(): boolean {
  return netStatus !== 'unconfigured' && onlineConfigured();
}

function hostRestart(): void {
  if (!onlineActive || netRole !== 'host') return;
  if (game.state === 'menu') return;
  winRecorded = false;
  mapOpen = false;
  onlineUnlockedNext = undefined;
  remoteEdges = { jump: false, grab: false, hook: false };
  game.restart();
  sendLobby(true);
  sendSnapshotNow();
}

// ───────────────────────── Онлайн: интерфейс комнаты и связи ─────────────────────────

function computeNetOverlay(now: number): NetOverlayState | null {
  if (!onlineActive) return null;
  if (netStatus === 'unconfigured' || !onlineConfigured()) {
    return {
      mode: 'unconfigured',
      title: 'Онлайн-режим не настроен',
      lead: 'В этой сборке нет адреса и ключа Supabase, поэтому комнаты не создаются. Локальная игра работает как обычно.',
      note: 'Соберите игру с переменными VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY — подробности в README.',
      retry: false,
    };
  }
  if (netRole === 'host') {
    if (game.state === 'menu') return null;
    if (netStatus !== 'connected') {
      return {
        mode: 'reconnect',
        title: 'Связь с сервером потеряна',
        lead: 'Переподключаемся… Игра остановлена и продолжится с того же места, как только связь вернётся.',
        note: 'Если связь не вернётся, можно создать новую комнату. Ссылка на неё будет новой.',
        retry: true,
      };
    }
    if (!peerOnline) {
      if (peerGone) {
        return {
          mode: 'wait-guest',
          title: 'Игрок 2 вышел из комнаты',
          lead: 'Игра остановлена. Он может вернуться по той же ссылке — или создайте новую комнату.',
          note: 'Ссылка-приглашение осталась прежней. Новую комнату можно создать кнопкой ниже.',
          retry: true,
        };
      }
      return {
        mode: 'wait-guest',
        title: 'Игрок 2 потерял связь',
        lead: 'Ждём переподключения игрока 2… Игра остановлена и продолжится с того же места.',
        note: 'Ссылка та же: пусть друг откроет её снова или нажмёт «Переподключиться».',
        retry: true,
      };
    }
    return null;
  }

  // Гость.
  if (closedByHost) {
    return {
      mode: 'closed',
      title: 'Комната закрыта',
      lead: 'Создатель комнаты закрыл комнату. Создайте свою комнату и позовите друга по новой ссылке.',
      note: 'Старая ссылка больше не работает. Новая комната получит собственную ссылку-приглашение.',
      retry: false,
    };
  }
  if (roomFull) {
    return {
      mode: 'full',
      title: 'Комната заполнена',
      lead: 'В этой комнате уже играют двое. Создайте свою комнату и получите новую ссылку.',
      note: 'В одной комнате могут быть только два игрока: создатель и один гость.',
      retry: false,
    };
  }
  if (game.state === 'menu') return null;
  if (netStatus !== 'connected') {
    return {
      mode: 'reconnect',
      title: 'Связь потеряна',
      lead: 'Переподключаемся к комнате… Как только связь вернётся, игра продолжится с того же места.',
      note: 'Комната остаётся той же. Можно нажать «Переподключиться сейчас» или создать свою комнату.',
      retry: true,
    };
  }
  if (peerId && !peerOnline) {
    const away = now - peerLastSeen;
    if (away > HOST_GONE_MS) {
      return {
        mode: 'host-gone',
        title: 'Хозяин комнаты не отвечает',
        lead: 'Возможно, комната закрыта или создатель закрыл браузер. Можно подождать, переподключиться или создать свою комнату.',
        note: 'Если создать свою комнату, вы станете игроком 1 и получите новую ссылку-приглашение.',
        retry: true,
      };
    }
    return {
      mode: 'host-gone',
      title: 'Хозяин комнаты потерял связь',
      lead: 'Ждём переподключения создателя комнаты… Комната остаётся той же, игра продолжится с этого места.',
      note: 'Если он не вернётся, через несколько секунд можно создать свою комнату.',
      retry: true,
    };
  }
  return null;
}

function renderNetOverlay(state: NetOverlayState | null): void {
  const key = state ? [state.mode, state.title, state.lead, state.note, state.retry ? '1' : '0'].join('|') : '';
  if (key === lastNetOverlayKey) return;
  lastNetOverlayKey = key;
  if (!state) return;
  netTitle.textContent = state.title;
  netLead.textContent = state.lead;
  netNote.textContent = state.note;
  netRetryBtn.hidden = !state.retry;
  netSpinner.hidden = !state.retry;
  netNewBtn.textContent = netRole === 'host' ? 'Создать новую комнату' : 'Создать свою комнату';
}

function updateRoomUi(): void {
  if (!onlineActive) return;
  const isHost = netRole === 'host';
  const level = game.levels[clampLevel(roomLevel)]!;

  // Связь с сервером.
  roomConn.classList.toggle('is-ok', netStatus === 'connected');
  roomConn.classList.toggle('is-bad', netStatus === 'disconnected' || netStatus === 'unconfigured');
  setText(
    roomConnText,
    netStatus === 'connected'
      ? 'Сервер на связи'
      : netStatus === 'connecting'
        ? 'Подключение…'
        : netStatus === 'unconfigured'
          ? 'Онлайн не настроен'
          : 'Нет связи с сервером',
  );

  if (isHost) {
    setText(roomEyebrow, 'Онлайн-кооператив · вы создатель комнаты');
    setText(roomTitle, peerOnline ? 'Игрок 2 подключился!' : 'Комната создана');
    setText(
      roomLead,
      peerOnline
        ? 'Друг в комнате. Выберите уровень и нажмите «Начать игру» — она начнётся у вас обоих одновременно.'
        : 'Отправьте другу ссылку-приглашение. Он откроет её на своём компьютере и сразу попадёт в эту комнату.',
    );
  } else {
    setText(roomEyebrow, 'Онлайн-кооператив · вы игрок 2');
    if (closedByHost) {
      setText(roomTitle, 'Комната закрыта');
      setText(roomLead, 'Создатель комнаты закрыл комнату. Создайте свою комнату и позовите друга по новой ссылке.');
    } else if (roomFull) {
      setText(roomTitle, 'Комната заполнена');
      setText(roomLead, 'В комнате уже играют двое. Создайте свою комнату — ссылка будет новой.');
    } else if (!peerOnline) {
      setText(roomTitle, 'Подключение к комнате…');
      setText(roomLead, 'Открываем комнату по ссылке. Это займёт пару секунд, регистрация не нужна.');
    } else if (hostInGame) {
      setText(roomTitle, 'Игра начинается!');
      setText(roomLead, 'Создатель комнаты запустил уровень — приготовьтесь.');
    } else {
      setText(roomTitle, 'Вы в комнате');
      setText(
        roomLead,
        'Создатель комнаты выбирает уровень. Когда он нажмёт «Начать игру», уровень запустится у вас обоих.',
      );
    }
  }

  roomInvite.hidden = !isHost;
  if (isHost && netRoom) {
    const url = buildInviteUrl(netRoom);
    if (roomLinkInput.value !== url) roomLinkInput.value = url;
  }

  let statusCls = '';
  let statusText = '';
  if (netStatus === 'unconfigured') {
    statusCls = 'is-bad';
    statusText = 'Онлайн-режим не настроен: нет ключей Supabase.';
  } else if (netStatus === 'connecting') {
    statusCls = 'is-warn';
    statusText = 'Подключение к серверу…';
  } else if (netStatus === 'disconnected') {
    statusCls = 'is-bad';
    statusText = 'Связь с сервером потеряна. Переподключаемся…';
  } else if (isHost) {
    if (peerOnline) {
      statusCls = 'is-ok';
      statusText = 'Игрок 2 в комнате — можно начинать!';
    } else if (peerGone) {
      statusCls = 'is-warn';
      statusText = 'Игрок 2 вышел из комнаты. Ждём, если он вернётся по той же ссылке.';
    } else {
      statusCls = 'is-warn';
      statusText = 'Ждём игрока 2… Отправьте другу ссылку-приглашение.';
    }
  } else if (closedByHost) {
    statusCls = 'is-bad';
    statusText = 'Комната закрыта создателем.';
  } else if (roomFull) {
    statusCls = 'is-bad';
    statusText = 'В комнате уже два игрока.';
  } else if (!peerOnline) {
    statusCls = 'is-warn';
    statusText = 'Ждём хозяина комнаты…';
  } else if (hostInGame) {
    statusCls = 'is-ok';
    statusText = 'Игра идёт!';
  } else {
    statusCls = 'is-ok';
    statusText = 'Хозяин в сети. Ждём, когда он начнёт игру.';
  }
  roomStatus.classList.toggle('is-ok', statusCls === 'is-ok');
  roomStatus.classList.toggle('is-warn', statusCls === 'is-warn');
  roomStatus.classList.toggle('is-bad', statusCls === 'is-bad');
  setText(roomStatusText, statusText);

  setText(roomLevelName, `Уровень ${clampLevel(roomLevel) + 1} · ${level.name}`);
  setText(
    roomRoles,
    isHost
      ? 'Вы — игрок 1 (Бублик, клавиши WASD). Друг — игрок 2 (Плюшка, стрелки).'
      : 'Вы — игрок 2 (Плюшка, стрелки). Создатель комнаты — игрок 1 (Бублик, WASD).',
  );
  roomMapBtn.disabled = closedByHost || roomFull || netStatus === 'unconfigured';
  roomStartBtn.hidden = !isHost;
  roomStartBtn.disabled = !isHost || !peerOnline || netStatus !== 'connected';
  setText(roomStartBtn, peerOnline ? 'Начать игру' : 'Ждём игрока 2…');
  setText(roomNewBtn, isHost ? 'Создать новую комнату' : 'Создать свою комнату');
  setText(roomLeaveBtn, isHost ? 'Закрыть комнату' : 'Выйти в меню');
}

async function copyInviteLink(): Promise<void> {
  const value = roomLinkInput.value;
  if (!value) return;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    ok = false;
  }
  if (!ok) {
    try {
      roomLinkInput.focus();
      roomLinkInput.select();
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
  }
  roomCopyHint.textContent = ok
    ? 'Ссылка скопирована. Отправьте её другу.'
    : 'Не удалось скопировать автоматически: выделите ссылку и нажмите Ctrl+C.';
  roomCopyHint.classList.toggle('is-ok', ok);
  window.clearTimeout(copyHintTimer);
  copyHintTimer = window.setTimeout(() => {
    roomCopyHint.textContent = DEFAULT_COPY_HINT;
    roomCopyHint.classList.remove('is-ok');
  }, 4500);
}

// ───────────────────────── Действия игрока ─────────────────────────

function startSelected(): void {
  if (onlineActive) return;
  let idx = selectedIndex;
  if (!isLevelUnlocked(game.levels, progress, idx)) {
    idx = highestUnlockedIndex(game.levels, progress);
  }
  selectedIndex = idx;
  winRecorded = false;
  mapOpen = false;
  game.startLevel(idx);
}

function restartCurrent(): void {
  if (onlineActive) {
    if (netRole === 'guest') {
      transport?.send({ t: 'restart' });
      return;
    }
    hostRestart();
    return;
  }
  winRecorded = false;
  mapOpen = false;
  game.restart();
}

function winNextAction(): void {
  if (game.state !== 'won') return;
  if (onlineActive && netRole === 'guest') {
    transport?.send({ t: 'next' });
    return;
  }
  if (game.hasNextLevel()) {
    const next = game.levelIndex + 1;
    const mp = mapProgress();
    if (!isLevelUnlocked(game.levels, mp, next)) {
      openMap();
      return;
    }
    selectedIndex = next;
    winRecorded = false;
    mapOpen = false;
    onlineUnlockedNext = undefined;
    game.startLevel(next);
    if (onlineActive) {
      roomLevel = next;
      sendLobby(true);
      sendSnapshotNow();
    }
  } else {
    openMap();
  }
}

function blurTarget(event: Event): void {
  const target = event.currentTarget as HTMLElement | null;
  target?.blur();
}

function toggleSound(): void {
  game.toggleSound();
}

// ───────────────────────── Кнопки интерфейса ─────────────────────────

startBtn.addEventListener('click', (event) => {
  startSelected();
  blurTarget(event);
});

modeOnlineBtn.addEventListener('click', (event) => {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
  if (code && onlineConfigured()) {
    enterGuestRoom(code);
  } else {
    createHostRoom();
  }
  blurTarget(event);
});

menuMapBtn.addEventListener('click', (event) => {
  openMap();
  blurTarget(event);
});

restartBtn.addEventListener('click', (event) => {
  if (mapOpen) return;
  if (onlineActive) {
    if (game.state === 'menu') return;
    restartCurrent();
  } else if (game.state === 'menu') {
    startSelected();
  } else {
    restartCurrent();
  }
  blurTarget(event);
});

soundBtn.addEventListener('click', (event) => {
  toggleSound();
  blurTarget(event);
});

winBtn.addEventListener('click', (event) => {
  restartCurrent();
  blurTarget(event);
});

winNextBtn.addEventListener('click', (event) => {
  winNextAction();
  blurTarget(event);
});

winMapBtn.addEventListener('click', (event) => {
  openMap();
  blurTarget(event);
});

loseBtn.addEventListener('click', (event) => {
  restartCurrent();
  blurTarget(event);
});

loseMapBtn.addEventListener('click', (event) => {
  openMap();
  blurTarget(event);
});

mapCloseBtn.addEventListener('click', (event) => {
  closeMap();
  updateRoomUi();
  blurTarget(event);
});

mapResetBtn.addEventListener('click', (event) => {
  if (onlineActive) return;
  if (!resetArmed) {
    resetArmed = true;
    mapResetBtn.textContent = 'Точно сбросить прогресс?';
    mapResetBtn.classList.add('is-danger');
    mapResetBtn.setAttribute('aria-pressed', 'true');
    window.clearTimeout(resetDisarmId);
    resetDisarmId = window.setTimeout(() => {
      if (resetArmed) disarmReset();
    }, 3500);
  } else {
    clearProgress();
    progress = emptyProgress();
    selectedIndex = 0;
    disarmReset();
    renderMap();
    updateMenuInfo();
  }
  blurTarget(event);
});

mapGrid.addEventListener('click', (event) => {
  const target = event.target as HTMLElement | null;
  const card = target?.closest<HTMLButtonElement>('button[data-level]');
  if (!card || card.disabled) return;
  const idx = Number(card.dataset.level);
  const mp = mapProgress();
  if (!Number.isInteger(idx) || !isLevelUnlocked(game.levels, mp, idx)) return;

  if (onlineActive) {
    selectedIndex = idx;
    if (netRole === 'host') {
      roomLevel = idx;
      if (mapOpen) closeMap();
      updateRoomUi();
      sendLobby(false);
    } else {
      roomLevel = idx;
      transport?.send({ t: 'select', levelIndex: idx });
      closeMap();
      updateRoomUi();
    }
    return;
  }

  selectedIndex = idx;
  winRecorded = false;
  mapOpen = false;
  disarmReset();
  game.startLevel(idx);
});

roomCopyBtn.addEventListener('click', (event) => {
  void copyInviteLink();
  blurTarget(event);
});

roomStartBtn.addEventListener('click', (event) => {
  hostStartGame();
  blurTarget(event);
});

roomMapBtn.addEventListener('click', (event) => {
  openMap();
  blurTarget(event);
});

roomNewBtn.addEventListener('click', (event) => {
  replaceRoomWithNew();
  blurTarget(event);
});

roomLeaveBtn.addEventListener('click', (event) => {
  leaveRoom(true);
  blurTarget(event);
});

roomLinkInput.addEventListener('focus', () => {
  roomLinkInput.select();
});

netRetryBtn.addEventListener('click', (event) => {
  if (onlineActive) {
    welcomed = false;
    lastJoinAt = 0;
    transport?.reconnectNow();
  }
  blurTarget(event);
});

netNewBtn.addEventListener('click', (event) => {
  replaceRoomWithNew();
  blurTarget(event);
});

netLeaveBtn.addEventListener('click', (event) => {
  leaveRoom(netRole === 'host');
  blurTarget(event);
});

window.addEventListener('pagehide', () => {
  if (!onlineActive || !transport) return;
  if (netRole === 'host') transport.send({ t: 'hostaway' });
  else transport.send({ t: 'bye' });
});

// ───────────────────────── Глобальные клавиши ─────────────────────────

function handleOnlineKeys(): void {
  const isHost = netRole === 'host';
  if (game.state === 'menu') {
    if (closedByHost || roomFull) return;
    if (isHost && input.wasPressed('Enter', 'NumpadEnter')) {
      hostStartGame();
      input.clearJustPressed();
    } else if (input.wasPressed('Escape')) {
      input.clearJustPressed();
      if (isHost) openMap();
    }
    return;
  }

  if (game.state === 'won') {
    if (input.wasPressed('Enter', 'NumpadEnter')) {
      winNextAction();
      input.clearJustPressed();
    } else if (input.wasPressed('KeyR')) {
      restartCurrent();
    } else if (input.wasPressed('Escape')) {
      input.clearJustPressed();
      openMap();
    }
    return;
  }

  if (game.state === 'lost') {
    if (input.wasPressed('KeyR')) {
      restartCurrent();
    } else if (input.wasPressed('Escape')) {
      input.clearJustPressed();
      openMap();
    }
    return;
  }

  if (input.wasPressed('KeyR')) {
    restartCurrent();
  } else if (input.wasPressed('Escape')) {
    input.clearJustPressed();
    if (isHost) openMap();
  }
}

function handleGlobalKeys(): void {
  if (input.wasPressed('KeyM')) {
    toggleSound();
  }

  if (mapOpen) {
    if (input.wasPressed('Escape')) {
      closeMap();
      updateRoomUi();
      input.clearJustPressed();
    }
    return;
  }

  if (onlineActive) {
    handleOnlineKeys();
    return;
  }

  if (game.state === 'menu') {
    if (input.wasPressed('Enter', 'NumpadEnter', 'Space')) {
      startSelected();
      // Space не должен превратиться в прыжок игрока 1 в тот же кадр.
      input.clearJustPressed();
    } else if (input.wasPressed('Escape')) {
      openMap();
      input.clearJustPressed();
    }
    return;
  }

  if (game.state === 'won') {
    if (input.wasPressed('Enter', 'NumpadEnter')) {
      winNextAction();
      input.clearJustPressed();
    } else if (input.wasPressed('KeyR')) {
      restartCurrent();
    } else if (input.wasPressed('Escape')) {
      openMap();
      input.clearJustPressed();
    }
    return;
  }

  if (game.state === 'lost') {
    if (input.wasPressed('KeyR')) {
      restartCurrent();
    } else if (input.wasPressed('Escape')) {
      openMap();
      input.clearJustPressed();
    }
    return;
  }

  if (input.wasPressed('KeyR')) {
    restartCurrent();
  } else if (input.wasPressed('Escape')) {
    openMap();
    input.clearJustPressed();
  }
}

// ───────────────────────── Синхронизация HUD и оверлеев ─────────────────────────

function currentOverlay(net: NetOverlayState | null): OverlayKey | null {
  if (mapOpen) return 'map';
  if (onlineActive) {
    if (net) return 'net';
    if (game.state === 'menu') return 'room';
    if (game.state === 'playing') return null;
    return game.state === 'won' ? 'won' : 'lost';
  }
  if (game.state === 'playing') return null;
  return game.state;
}

function syncUi(): void {
  const snap = game.getHudSnapshot();
  const state = snap.state;
  const netState = computeNetOverlay(performance.now());
  renderNetOverlay(netState);
  const overlay = currentOverlay(netState);

  // Оверлеи.
  if (overlay !== lastOverlay) {
    stage.classList.toggle('is-menu', overlay === 'menu' || overlay === 'map' || overlay === 'room');
    for (const key of overlayKeys) {
      const node = overlays[key];
      const visible = overlay === key;
      node.classList.toggle('is-visible', visible);
      node.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }
    lastOverlay = overlay;
    if (overlay === 'menu') updateMenuInfo();
    if (overlay === 'room') updateRoomUi();
  } else if (overlay === 'room') {
    updateRoomUi();
  }

  // Целостность.
  const integer = Math.round(snap.integrity);
  const integrityText = `${integer}%`;
  if (hudIntegrity.textContent !== integrityText) hudIntegrity.textContent = integrityText;
  hudIntegrityBar.setAttribute('aria-valuenow', String(integer));
  hudIntegrityFill.style.width = `${Math.max(0, Math.min(100, snap.integrity))}%`;
  hudIntegrityFill.classList.toggle('is-mid', snap.integrity < 65 && snap.integrity >= 32);
  hudIntegrityFill.classList.toggle('is-low', snap.integrity < 32);
  hudIntegrityCard.classList.toggle(
    'is-critical',
    snap.integrity < 22 && state === 'playing' && !game.cargo.broken,
  );
  if (hudIntegrityNote.textContent !== snap.integrityNote) {
    hudIntegrityNote.textContent = snap.integrityNote;
  }

  // Таймер, этап и уровень.
  const timeText = game.getTimeText();
  if (hudTimer.textContent !== timeText) hudTimer.textContent = timeText;
  const stageText = `${Math.min(snap.stageCount, snap.checkpoint + 1)}/${snap.stageCount}`;
  if (hudStage.textContent !== stageText) hudStage.textContent = stageText;
  const levelText = `Уровень ${snap.levelIndex + 1}/${snap.levelCount} · ${snap.levelName}`;
  if (hudLevel.textContent !== levelText) hudLevel.textContent = levelText;

  // Кнопка звука.
  const soundLabel = snap.soundEnabled ? 'Звук: вкл' : 'Звук: выкл';
  if (soundBtn.textContent !== soundLabel) soundBtn.textContent = soundLabel;
  soundBtn.setAttribute('aria-pressed', snap.soundEnabled ? 'true' : 'false');

  // Тост.
  const toastText = game.toastTime > 0 ? game.toastText : '';
  if (toastText !== lastToast) {
    if (toastText) toast.textContent = toastText;
    toast.classList.toggle('is-visible', toastText !== '');
    lastToast = toastText;
  }

  if (state === 'won') {
    if (!winRecorded) {
      winRecorded = true;
      const stars = game.getWinStars();
      const result = recordLevelResult(game.levels, progress, game.level.id, {
        stars,
        integrity: game.cargo.integrity,
        time: game.time,
      });
      progress = result.progress;
      saveProgress(progress);
      let unlockName: string | null = result.unlockedNext?.name ?? null;
      if (result.unlockedNext) {
        selectedIndex = Math.min(game.levels.length - 1, game.levelIndex + 1);
      }
      if (onlineActive && netRole === 'host') {
        onlineProgress = progress;
        broadcastProgress(unlockName);
      }
      if (onlineActive && netRole === 'guest') {
        unlockName = onlineUnlockedNext !== undefined ? onlineUnlockedNext : unlockName;
      }

      winStars.innerHTML = starsMarkup(stars);
      winStars.setAttribute('aria-label', `Звёзды за прохождение: ${stars} из ${MAX_STARS_PER_LEVEL}`);
      winLevel.textContent = `Уровень ${game.levelIndex + 1} из ${game.levels.length} · ${game.level.name}`;
      winNextBtn.innerHTML = game.hasNextLevel()
        ? 'Следующий уровень <kbd>Enter</kbd>'
        : 'Карта уровней <kbd>Enter</kbd>';

      let unlockText = '';
      if (unlockName) {
        unlockText = `Открыт новый уровень: «${unlockName}»!`;
      } else if (!game.hasNextLevel()) {
        unlockText = 'Это последний уровень кампании — все тропы пройдены!';
      }
      winUnlock.textContent = unlockText;
      winUnlock.hidden = unlockText === '';
      winUnlock.classList.toggle('is-visible', unlockText !== '');
    }

    // У гостя прогресс от хоста может прийти чуть позже экрана победы.
    if (onlineActive && netRole === 'guest' && onlineUnlockedNext !== undefined) {
      const hostText = onlineUnlockedNext
        ? `Открыт новый уровень: «${onlineUnlockedNext}»!`
        : !game.hasNextLevel()
          ? 'Это последний уровень кампании — все тропы пройдены!'
          : '';
      if (winUnlock.textContent !== hostText && winUnlock.classList.contains('is-visible') !== (hostText !== '')) {
        winUnlock.textContent = hostText;
        winUnlock.hidden = hostText === '';
        winUnlock.classList.toggle('is-visible', hostText !== '');
      }
    }

    winRating.textContent = game.getWinRating();
    winTime.textContent = timeText;
    winIntegrity.textContent = `${integer}%`;
    winStage.textContent = `${snap.stageCount}/${snap.stageCount}`;

    winOnlineNote.hidden = !onlineActive;
    if (onlineActive) {
      setText(
        winOnlineNote,
        netRole === 'guest'
          ? 'Онлайн: следующий уровень запускает создатель комнаты. Нажмите Enter, чтобы попросить его, или выберите уровень на карте. R — попросить перезапуск.'
          : 'Онлайн: следующий уровень и перезапуск применятся у обоих игроков одновременно.',
      );
    }
  } else {
    winRecorded = false;
    if (onlineActive) {
      onlineUnlockedNext = undefined;
      winOnlineNote.hidden = true;
    }
  }

  if (state === 'lost') {
    loseReason.textContent = snap.reason;
    loseTime.textContent = timeText;
    loseStage.textContent = stageText;
    const loseLevelText = `Уровень ${snap.levelIndex + 1} из ${snap.levelCount} · ${snap.levelName}`;
    if (loseLevel.textContent !== loseLevelText) loseLevel.textContent = loseLevelText;
    loseOnlineNote.hidden = !onlineActive;
    if (onlineActive) {
      setText(
        loseOnlineNote,
        netRole === 'guest'
          ? 'Онлайн: R или «Попробовать снова» попросит создателя комнаты перезапустить уровень.'
          : 'Онлайн: перезапуск начнётся у обоих игроков одновременно.',
      );
    }
  } else {
    loseOnlineNote.hidden = true;
  }
}

// ───────────────────────── Игровой цикл ─────────────────────────

const heldNow: Controls = emptyControls();
let pendingEdges: Controls = emptyControls();
let hasPendingEdges = false;

function collectFrameInput(): void {
  const fresh = input.buildControls();
  heldNow.p1.left = fresh.p1.left;
  heldNow.p1.right = fresh.p1.right;
  heldNow.p1.jumpHeld = fresh.p1.jumpHeld;
  heldNow.p2.left = fresh.p2.left;
  heldNow.p2.right = fresh.p2.right;
  heldNow.p2.jumpHeld = fresh.p2.jumpHeld;

  const edgeP1 = fresh.p1.jumpPressed || fresh.p1.grabPressed || fresh.p1.hookPressed;
  const edgeP2 = fresh.p2.jumpPressed || fresh.p2.grabPressed || fresh.p2.hookPressed;
  if (edgeP1 || edgeP2) {
    pendingEdges.p1.jumpPressed ||= fresh.p1.jumpPressed;
    pendingEdges.p1.grabPressed ||= fresh.p1.grabPressed;
    pendingEdges.p1.hookPressed ||= fresh.p1.hookPressed;
    pendingEdges.p2.jumpPressed ||= fresh.p2.jumpPressed;
    pendingEdges.p2.grabPressed ||= fresh.p2.grabPressed;
    pendingEdges.p2.hookPressed ||= fresh.p2.hookPressed;
    hasPendingEdges = true;
  }
}

function buildStepControls(withEdges: boolean): Controls {
  const c = emptyControls();
  c.p1.left = heldNow.p1.left;
  c.p1.right = heldNow.p1.right;
  c.p1.jumpHeld = heldNow.p1.jumpHeld;
  c.p2.left = heldNow.p2.left;
  c.p2.right = heldNow.p2.right;
  c.p2.jumpHeld = heldNow.p2.jumpHeld;
  if (withEdges) {
    c.p1.jumpPressed = pendingEdges.p1.jumpPressed;
    c.p1.grabPressed = pendingEdges.p1.grabPressed;
    c.p1.hookPressed = pendingEdges.p1.hookPressed;
    c.p2.jumpPressed = pendingEdges.p2.jumpPressed;
    c.p2.grabPressed = pendingEdges.p2.grabPressed;
    c.p2.hookPressed = pendingEdges.p2.hookPressed;
  }
  return c;
}

function buildHostOnlineControls(withEdges: boolean): Controls {
  const c = emptyControls();
  c.p1.left = heldNow.p1.left;
  c.p1.right = heldNow.p1.right;
  c.p1.jumpHeld = heldNow.p1.jumpHeld;
  if (withEdges) {
    c.p1.jumpPressed = pendingEdges.p1.jumpPressed;
    c.p1.grabPressed = pendingEdges.p1.grabPressed;
    c.p1.hookPressed = pendingEdges.p1.hookPressed;
  }
  c.p2.left = remote.l;
  c.p2.right = remote.r;
  c.p2.jumpHeld = remote.j;
  if (withEdges) {
    c.p2.jumpPressed = remoteEdges.jump;
    c.p2.grabPressed = remoteEdges.grab;
    c.p2.hookPressed = remoteEdges.hook;
  }
  return c;
}

function clearPendingEdges(): void {
  pendingEdges = emptyControls();
  hasPendingEdges = false;
}

function clearRemoteEdges(): void {
  remoteEdges = { jump: false, grab: false, hook: false };
}

/** Гость рассылает состояние своих клавиш (игрок 2, стрелки). */
function guestSendInput(now: number): void {
  if (!onlineActive || netRole !== 'guest' || !transport || netStatus !== 'connected') return;
  if (game.state !== 'playing') return;
  const p2 = input.buildControls().p2;
  const k: GuestKeys = {
    l: p2.left,
    r: p2.right,
    j: p2.jumpHeld,
    g: p2.grabPressed,
    h: p2.hookPressed,
  };
  const edge = p2.jumpPressed || p2.grabPressed || p2.hookPressed;
  const changed = k.l !== lastSentKeys.l || k.r !== lastSentKeys.r || k.j !== lastSentKeys.j;
  if (!edge && !changed && now - lastGuestInputAt < INPUT_INTERVAL_MS) return;
  lastGuestInputAt = now;
  lastSentKeys = { ...k };
  guestSeq++;
  transport.send({ t: 'in', seq: guestSeq, k });
}

function netTick(now: number): void {
  if (!onlineActive || !transport) return;
  if (netStatus === 'connected') {
    if (now - lastHbAt >= HB_INTERVAL_MS) {
      lastHbAt = now;
      transport.send({ t: 'hb' });
    }
    if (netRole === 'host') {
      if (game.state !== 'menu' && !mapOpen) {
        if (now - lastSnapAt >= SNAP_INTERVAL_MS) {
          lastSnapAt = now;
          transport.send({ t: 'snap', s: game.getNetSnapshot() });
        }
      } else if (game.state === 'menu' && peerOnline && now - lastLobbyAt >= LOBBY_INTERVAL_MS) {
        sendLobby(false);
      }
    } else if (!welcomed && !closedByHost && !roomFull && now - lastJoinAt >= JOIN_INTERVAL_MS) {
      sendJoin();
    }
  }

  if (netRole === 'guest') guestSendInput(now);

  // Присутствие собеседника по времени последнего сообщения.
  const alive = peerId !== null && now - peerLastSeen < PEER_TIMEOUT_MS;
  if (peerOnline && !alive) {
    peerOnline = false;
    if (netRole === 'host') peerGone = false;
  } else if (!peerOnline && alive) {
    peerOnline = true;
  }
}

let lastTime = performance.now();
let accumulator = 0;

function frame(now: number): void {
  const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  handleGlobalKeys();
  collectFrameInput();

  if (onlineActive) {
    netTick(now);
    if (netRole === 'host') {
      const canSim = game.state === 'playing' && peerOnline && netStatus === 'connected';
      if (canSim) {
        accumulator += rawDt;
        let steps = 0;
        while (accumulator >= FIXED_DT && steps < 12) {
          // Кратковременные нажатия (прыжок, взяться, крюк) приходят и от гостя,
          // поэтому передаём их в шаг всегда: после шага они сбрасываются.
          const controls = buildHostOnlineControls(true);
          game.update(FIXED_DT, controls);
          clearPendingEdges();
          clearRemoteEdges();
          accumulator -= FIXED_DT;
          steps++;
          if (game.state !== 'playing') break;
        }
        if (steps >= 12 || game.state !== 'playing') accumulator = 0;
      } else {
        accumulator = 0;
        if (game.state !== 'playing') {
          // Анимации частиц на экранах победы/поражения и в лобби.
          if (game.state === 'menu') game.update(Math.min(rawDt, 1 / 30), emptyControls());
          else game.updateGuestView(0);
        }
      }
    } else {
      accumulator = 0;
      // Гость не считает физику: он плавно показывает снимки хоста.
      game.updateGuestView(Math.min(rawDt, 1 / 30));
      const wantMusic = game.state === 'playing';
      if (wantMusic !== guestMusicOn) {
        guestMusicOn = wantMusic;
        game.audio.setMusicActive(wantMusic);
        if (wantMusic) game.audio.unlock();
      }
    }
  } else if (game.state === 'playing') {
    accumulator += rawDt;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 12) {
      const controls = buildStepControls(hasPendingEdges);
      game.update(FIXED_DT, controls);
      clearPendingEdges();
      accumulator -= FIXED_DT;
      steps++;
      if (game.state !== 'playing') break;
    }
    if (steps >= 12) accumulator = 0;
    if (game.state !== 'playing') accumulator = 0;
  } else {
    accumulator = 0;
    // В меню и на экранах результата анимации (частицы, конфетти) продолжают жить.
    game.update(Math.min(rawDt, 1 / 30), emptyControls());
  }

  input.clearJustPressed();
  renderer.render(game);
  syncUi();
  window.requestAnimationFrame(frame);
}

// ───────────────────────── Публичный отладочный доступ ─────────────────────────

declare global {
  interface Window {
    __cakeGame?: {
      getState: () => Record<string, unknown>;
      start: () => void;
      startLevel: (index: number) => void;
      restart: () => void;
      place: (opts: DebugPlaceOptions) => void;
      setIntegrity: (value: number) => void;
      getLevels: () => Array<Record<string, unknown>>;
      getProgress: () => CourseProgress;
      resetProgress: () => void;
      openMap: () => void;
      closeMap: () => void;
      constants: { rope: number; grabReach: number; cargoRadius: number };
    };
    __cakeNet?: {
      info: () => Record<string, unknown>;
      createRoom: () => void;
      joinRoom: (code: string) => void;
      leave: () => void;
      start: () => void;
      restart: () => void;
      selectLevel: (index: number) => void;
      inviteUrl: () => string;
      snapshot: () => NetSnapshot | null;
    };
  }
}

function debugStartLevel(index: number): void {
  const safe = clampLevel(index);
  selectedIndex = safe;
  winRecorded = false;
  mapOpen = false;
  if (onlineActive && netRole === 'host') {
    roomLevel = safe;
    onlineUnlockedNext = undefined;
    game.startLevel(safe);
    sendLobby(true);
    sendSnapshotNow();
    return;
  }
  game.startLevel(safe);
}

window.__cakeGame = {
  getState: () => JSON.parse(JSON.stringify(game.getDebugState())) as Record<string, unknown>,
  start: () => {
    selectedIndex = 0;
    winRecorded = false;
    mapOpen = false;
    game.start();
  },
  startLevel: (index: number) => debugStartLevel(index),
  restart: () => restartCurrent(),
  place: (opts: DebugPlaceOptions) => game.debugPlace(opts),
  setIntegrity: (value: number) => game.debugSetIntegrity(value),
  getLevels: () =>
    game.levels.map((level, index) => ({
      index,
      id: level.id,
      name: level.name,
      difficulty: level.difficulty,
      width: level.width,
      stages: level.checkpoints.length,
    })),
  getProgress: () => JSON.parse(JSON.stringify(progress)) as CourseProgress,
  resetProgress: () => {
    clearProgress();
    progress = emptyProgress();
    selectedIndex = 0;
    disarmReset();
    if (mapOpen) renderMap();
    updateMenuInfo();
  },
  openMap: () => openMap(),
  closeMap: () => closeMap(),
  constants: { rope: CARGO.rope, grabReach: CARGO.grabReach, cargoRadius: CARGO.radius },
};

window.__cakeNet = {
  info: () => ({
    active: onlineActive,
    role: netRole,
    room: netRoom,
    clientId: netClientId,
    transport: netStatus,
    peerId,
    peerOnline,
    peerGone,
    welcomed,
    closedByHost,
    roomFull,
    hostInGame,
    roomLevel,
    gameState: game.state,
    onlineProgress: JSON.parse(JSON.stringify(onlineProgress)) as CourseProgress,
    inviteUrl: netRoom ? buildInviteUrl(netRoom) : '',
  }),
  createRoom: () => createHostRoom(),
  joinRoom: (code: string) => {
    const normalized = normalizeRoomCode(code);
    if (normalized) enterGuestRoom(normalized);
  },
  leave: () => leaveRoom(true),
  start: () => hostStartGame(),
  restart: () => restartCurrent(),
  selectLevel: (index: number) => {
    const idx = clampLevel(index);
    if (onlineActive && netRole === 'host') {
      onlineProgress = progress;
      if (isLevelUnlocked(game.levels, onlineProgress, idx)) {
        roomLevel = idx;
        selectedIndex = idx;
        sendLobby(game.state !== 'menu' && game.state !== 'won' && game.state !== 'lost');
        updateRoomUi();
      }
    } else if (onlineActive && netRole === 'guest') {
      transport?.send({ t: 'select', levelIndex: idx });
    }
  },
  inviteUrl: () => (netRoom ? buildInviteUrl(netRoom) : ''),
  snapshot: () => (game.state === 'menu' ? null : game.getNetSnapshot()),
};

// ───────────────────────── Старт: ссылка-приглашение или меню ─────────────────────────

function bootFromUrl(): void {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
  if (!code) return;
  if (!onlineConfigured()) {
    console.warn('Ссылка ведёт в онлайн-комнату, но сборка без ключей Supabase.');
    return;
  }
  const session = loadSession(code);
  if (session?.role === 'host') {
    selectedIndex = highestUnlockedIndex(game.levels, progress);
    setupRoom('host', code, session.clientId);
  } else {
    enterGuestRoom(code, session?.clientId ?? makeClientId());
  }
}

bootFromUrl();
syncUi();
window.requestAnimationFrame((now) => {
  lastTime = now;
  window.requestAnimationFrame(frame);
});
