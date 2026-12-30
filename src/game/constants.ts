export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_H = 720;
export const FIXED_DT = 1 / 120;

export const PLAYER = {
  width: 26,
  height: 54,
  speed: 290,
  groundAccel: 2700,
  airAccel: 1700,
  groundFriction: 3000,
  airFriction: 420,
  gravity: 1900,
  jumpSpeed: 680,
  maxFall: 1150,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  handHeight: 86,
  pitY: 790,
} as const;

export const CARGO = {
  /** Расстояние между точками крепления на подносе. */
  rod: 92,
  /** Радиус столкновения каждой точки с миром. */
  radius: 24,
  /** Максимальная длина верёвки от рук игрока до края подноса. */
  rope: 94,
  /** Насколько далеко от края подноса можно схватиться. */
  grabReach: 112,
  /** Длина троса, на котором торт висит на крюке. */
  hookRope: 128,
  gravity: 1900,
  maxSpeed: 1500,
  maxIntegrity: 100,
} as const;

export const INTEGRITY_NOTES: Array<{ min: number; text: string }> = [
  { min: 85, text: 'Цел как новенький' },
  { min: 65, text: 'Слегка помят, но горд собой' },
  { min: 40, text: 'Осыпается. Держите крепче!' },
  { min: 18, text: 'Держится на честном слове!' },
  { min: 0.001, text: 'Ещё чуть-чуть — и прощай, Наполеон' },
  { min: 0, text: 'Разбит. Кондитеры плачут' },
];

export const PLAYER_NAMES = ['Бублик', 'Плюшка'] as const;

export const COLORS = {
  ink: '#34203f',
  inkDeep: '#22112d',
  cream: '#fff7e4',
  cakeSponge: '#f0b55f',
  cakeLight: '#ffe0a3',
  cakeDark: '#c87c3c',
  cherry: '#ff4d62',
  grass: '#8ed35c',
  grassDark: '#5fae4b',
} as const;
