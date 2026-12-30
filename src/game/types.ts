export type GameState = 'menu' | 'playing' | 'won' | 'lost';

export type Mood = 'idle' | 'happy' | 'worried' | 'scared' | 'dizzy' | 'joy' | 'wink';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SolidKind = 'ground' | 'step' | 'plateau' | 'plank' | 'bank' | 'stone' | 'gate';

export interface BlinkDef {
  /** Сколько секунд блок твёрдый. */
  on: number;
  /** Сколько секунд блок исчезает. */
  off: number;
  /** Сдвиг цикла в секундах. */
  phase?: number;
}

export interface Solid extends Rect {
  kind: SolidKind;
  id?: string;
  /** Исчезающий блок: мигает по таймеру. */
  blink?: BlinkDef;
}

/** Движущаяся платформа или лифт. */
export interface MoverDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'platform' | 'lift';
  axis: 'x' | 'y';
  /** На сколько пикселей платформа уезжает от базовой точки (знак задаёт направление). */
  travel: number;
  /** Полный цикл туда-обратно, секунды. */
  period: number;
  /** Сдвиг цикла 0..1. */
  phase?: number;
}

/** Секретная звезда, спрятанная на уровне. */
export interface SecretDef {
  id: string;
  x: number;
  y: number;
}

/** Время для медалей: золото — не позже gold, серебро — silver, бронза — bronze. */
export interface MedalTimes {
  gold: number;
  silver: number;
  bronze: number;
}

export interface Slope {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  id: string;
}

export interface Sign {
  x: number;
  y: number;
  w: number;
  lines: string[];
}

export interface PressurePlateDef {
  id: 'A' | 'B';
  x: number;
  w: number;
}

export interface PitDef {
  x1: number;
  x2: number;
  y: number;
}

export interface HazardDef extends Rect {
  kind: 'spikes';
}

export interface GateDef {
  x: number;
  y: number;
  w: number;
  h: number;
  housingY: number;
  /** 'any' — хватит одной плиты, 'both' — нужны все плиты сразу (кооп-действие). */
  mode?: 'any' | 'both';
  /** Если true, ворота остаются открытыми до конца уровня. */
  latch?: boolean;
}

export interface HookDef {
  x: number;
  y: number;
  beamY: number;
  beamX1: number;
  beamX2: number;
}

export interface CheckpointDef {
  p1: [number, number];
  p2: [number, number];
  cargo: [number, number];
  trigger: {
    minP1X: number;
    minP2X: number;
    minCargoX: number;
  };
  label: string;
}

export interface FinishDef {
  triggerX: number;
  minPlayerX: number;
  bannerX: number;
  doorX: number;
  groundY: number;
}

export interface LevelTheme {
  /** Четыре цвета неба сверху вниз. */
  sky: [string, string, string, string];
  hillsFar: string;
  hillsNear: string;
  stars?: boolean;
  cloudFill?: string;
  cloudShade?: string;
  hazeTop?: string;
  hazeBottom?: string;
  sun?: {
    glow: string;
    ray: string;
    body: string;
    stroke: string;
    face: string;
    blush: string;
  };
}

export interface GarlandDef {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  sag: number;
  seed: number;
}

export interface LevelData {
  id: string;
  /** Короткое название для карты уровней и HUD. */
  name: string;
  /** Одна строка-описание для карточки уровня. */
  tagline: string;
  difficulty: 1 | 2 | 3;
  /** Оформление фона; без темы используется дневное небо первого уровня. */
  theme?: LevelTheme;
  garlands?: GarlandDef[];
  width: number;
  spawn: {
    p1: [number, number];
    p2: [number, number];
    cargo: [number, number];
  };
  solids: Solid[];
  slopes: Slope[];
  pits: PitDef[];
  hazards: HazardDef[];
  plateGroundY: number;
  plates: PressurePlateDef[];
  gate: GateDef;
  hook?: HookDef;
  signs: Sign[];
  checkpoints: CheckpointDef[];
  finish: FinishDef;
  /** Пороги времени для золотой, серебряной и бронзовой медалей, секунды. */
  medals?: MedalTimes;
  /** Движущиеся платформы и лифты. */
  movers?: MoverDef[];
  /** Секретные звёзды. */
  secrets?: SecretDef[];
  /** Зоны ветра: сдвигают игрока по горизонтали. */
  wind?: WindDef[];
}

/** Ветер в прямоугольной зоне: force — скорость сноса в px/s (знак — направление). */
export interface WindDef {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  force: number;
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  grabPressed: boolean;
  hookPressed: boolean;
}

export interface Controls {
  p1: PlayerInput;
  p2: PlayerInput;
}

export function emptyPlayerInput(): PlayerInput {
  return {
    left: false,
    right: false,
    jumpHeld: false,
    jumpPressed: false,
    grabPressed: false,
    hookPressed: false,
  };
}

export function emptyControls(): Controls {
  return { p1: emptyPlayerInput(), p2: emptyPlayerInput() };
}

export interface HudSnapshot {
  levelIndex: number;
  levelCount: number;
  levelName: string;
  integrity: number;
  integrityNote: string;
  time: number;
  checkpoint: number;
  stageCount: number;
  state: GameState;
  reason: string;
  soundEnabled: boolean;
}

export interface CargoSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  integrity: number;
  onGround: boolean;
  hooked: boolean;
  broken: boolean;
  heldBy: [boolean, boolean];
  integrityShake: number;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  holding: boolean;
  gripSlot: -1 | 1 | 0;
  gripStrength: number;
  mood: Mood;
}
