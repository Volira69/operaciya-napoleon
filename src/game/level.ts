import type { LevelData } from './types';

/**
 * Десять уровней кампании. Первые три собраны из проверенных механик: плиты
 * и ворота, вафельный мостик, наклонные доски, крюк, шипы, ямы. Уровни 4–6
 * добавляют движущиеся платформы, лифты, исчезающие блоки и совместные ворота:
 * их открывают, только если оба игрока одновременно встанут на плиты A и B.
 * Уровни 7–9 развивают по одной новой механике (ветер, узкие проходы с лифтом,
 * исчезающие блоки над пропастью), а 10-й финальный собирает всё вместе.
 */
export function createLevels(): LevelData[] {
  return [
    createSweetRoute(),
    createCherryTrail(),
    createMoonGlaze(),
    createCaramelLift(),
    createWaferWorks(),
    createStarExpress(),
    createSugarWind(),
    createMintMaze(),
    createWaferAbyss(),
    createCreamPalace(),
  ];
}

/** Уровень 1. Дневной «Сладкий маршрут» — исходный уровень без изменений. */
function createSweetRoute(): LevelData {
  return {
    id: 'sweet-route',
    name: 'Сладкий маршрут',
    tagline: 'Классика: ступеньки, ворота, вафельный мостик, крюк и шипы.',
    difficulty: 1,
    width: 5380,
    spawn: {
      p1: [360, 600],
      p2: [560, 600],
      cargo: [460, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1020, h: 260, kind: 'ground' },
      { x: 820, y: 570, w: 150, h: 290, kind: 'step' },
      { x: 970, y: 540, w: 150, h: 320, kind: 'step' },
      { x: 1120, y: 510, w: 1240, h: 350, kind: 'plateau' },

      { x: 2368, y: 510, w: 256, h: 16, kind: 'plank', id: 'jam-bridge' },

      { x: 2630, y: 510, w: 270, h: 350, kind: 'bank' },
      { x: 3150, y: 370, w: 220, h: 490, kind: 'plateau' },
      { x: 3440, y: 450, w: 80, h: 18, kind: 'stone', id: 'hook-stone' },
      { x: 3590, y: 370, w: 610, h: 490, kind: 'bank' },

      { x: 4480, y: 560, w: 1000, h: 300, kind: 'ground' },
    ],
    slopes: [
      { x1: 2900, y1: 510, x2: 3150, y2: 370, id: 'ramp-up' },
      { x1: 4200, y1: 370, x2: 4480, y2: 560, id: 'ramp-down' },
    ],
    pits: [
      { x1: 2360, x2: 2640, y: 678 },
      { x1: 3370, x2: 3590, y: 678 },
    ],
    hazards: [{ x: 3830, y: 340, w: 120, h: 30, kind: 'spikes' }],
    plateGroundY: 510,
    plates: [
      { id: 'A', x: 1470, w: 92 },
      { id: 'B', x: 1940, w: 92 },
    ],
    gate: { x: 1642, y: 250, w: 34, h: 260, housingY: 228 },
    hook: { x: 3480, y: 195, beamY: 132, beamX1: 3358, beamX2: 3602 },
    signs: [
      {
        x: 150,
        y: 360,
        w: 230,
        lines: ['Торт «Наполеон»', 'Хрупкий! Целостность: 100%'],
      },
      {
        x: 690,
        y: 382,
        w: 228,
        lines: ['Ступеньки!', 'Разойдитесь и прыгайте', 'вдвоём — так торт выше'],
      },
      {
        x: 1318,
        y: 298,
        w: 222,
        lines: ['Плита держит ворота,', 'пока на ней кто-то стоит'],
      },
      {
        x: 1842,
        y: 302,
        w: 208,
        lines: ['Один — на плите,', 'другой везёт торт'],
      },
      {
        x: 2254,
        y: 298,
        w: 218,
        lines: ['Джемовая пропасть!', 'Идите по мостику'],
      },
      {
        x: 2786,
        y: 292,
        w: 204,
        lines: ['Наклонная доска', 'Держите равновесие!'],
      },
      {
        x: 3242,
        y: 168,
        w: 218,
        lines: ['Крюк: E / Пр. Shift', 'Подвесьте торт и прыгайте'],
      },
      {
        x: 3706,
        y: 170,
        w: 214,
        lines: ['Карамельные шипы!', 'Поднимите торт выше'],
      },
      {
        x: 4668,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 10, x2: 360, y1: 286, y2: 272, sag: 26, seed: 1 },
      { x1: 2010, x2: 2310, y1: 252, y2: 244, sag: 20, seed: 2 },
      { x1: 3624, x2: 3938, y1: 126, y2: 120, sag: 18, seed: 3 },
      { x1: 4560, x2: 4770, y1: 300, y2: 292, sag: 22, seed: 4 },
    ],
    checkpoints: [
      {
        p1: [360, 600],
        p2: [560, 600],
        cargo: [460, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1205, 510],
        p2: [1375, 510],
        cargo: [1290, 486],
        trigger: { minP1X: 1150, minP2X: 1150, minCargoX: 1165 },
        label: 'Ступеньки покорены',
      },
      {
        p1: [2080, 510],
        p2: [2260, 510],
        cargo: [2170, 486],
        trigger: { minP1X: 2050, minP2X: 2050, minCargoX: 2030 },
        label: 'Ворота пройдены',
      },
      {
        p1: [2685, 510],
        p2: [2865, 510],
        cargo: [2775, 486],
        trigger: { minP1X: 2650, minP2X: 2650, minCargoX: 2680 },
        label: 'Дощечки позади',
      },
      {
        p1: [3190, 370],
        p2: [3355, 370],
        cargo: [3275, 346],
        trigger: { minP1X: 3160, minP2X: 3160, minCargoX: 3210 },
        label: 'Перед крюком',
      },
      {
        p1: [3605, 370],
        p2: [3770, 370],
        cargo: [3690, 346],
        trigger: { minP1X: 3600, minP2X: 3600, minCargoX: 3620 },
        label: 'Крюк позади',
      },
      {
        p1: [4000, 370],
        p2: [4170, 370],
        cargo: [4090, 346],
        trigger: { minP1X: 3990, minP2X: 3990, minCargoX: 4000 },
        label: 'Шипы позади',
      },
      {
        p1: [4560, 560],
        p2: [4740, 560],
        cargo: [4650, 536],
        trigger: { minP1X: 4492, minP2X: 4492, minCargoX: 4550 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 4860,
      minPlayerX: 4790,
      bannerX: 4870,
      doorX: 5130,
      groundY: 560,
    },
    medals: { gold: 80, silver: 120, bronze: 200 },
    secrets: [{ id: 'sweet-1', x: 900, y: 470 }],
  };
}

/**
 * Уровень 2. Закатная «Вишнёвая тропа»: длинный мостик в самом начале,
 * ворота на приподнятом плато, крюк над пропастью и шипы на спуске к финишу.
 */
function createCherryTrail(): LevelData {
  return {
    id: 'cherry-trail',
    name: 'Вишнёвая тропа',
    tagline: 'Закат, длинный мостик, ворота на плато и крюк над пропастью.',
    difficulty: 2,
    theme: {
      sky: ['#5d58c8', '#ee7fa6', '#ffb27d', '#ffe0a3'],
      hillsFar: '#eaa0c4',
      hillsNear: '#c678ae',
      cloudFill: 'rgba(255, 236, 231, 0.78)',
      cloudShade: 'rgba(255, 150, 160, 0.28)',
      hazeTop: 'rgba(255, 222, 190, 0)',
      hazeBottom: 'rgba(255, 186, 160, 0.38)',
      sun: {
        glow: 'rgba(255, 214, 150, 0.65)',
        ray: '#ffc76b',
        body: '#ffe08a',
        stroke: '#e2804f',
        face: '#7a3a2a',
        blush: 'rgba(255, 120, 110, 0.4)',
      },
    },
    width: 5570,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 900, h: 260, kind: 'ground' },

      { x: 714, y: 600, w: 292, h: 16, kind: 'plank', id: 'cherry-bridge' },

      { x: 1026, y: 600, w: 434, h: 260, kind: 'bank' },
      { x: 1700, y: 470, w: 1360, h: 400, kind: 'plateau' },
      { x: 3310, y: 370, w: 300, h: 490, kind: 'plateau' },
      { x: 3680, y: 450, w: 80, h: 18, kind: 'stone', id: 'hook-stone' },
      { x: 3830, y: 370, w: 700, h: 490, kind: 'bank' },

      { x: 4810, y: 560, w: 900, h: 300, kind: 'ground' },
    ],
    slopes: [
      { x1: 1460, y1: 600, x2: 1700, y2: 470, id: 'ramp-up-1' },
      { x1: 3060, y1: 470, x2: 3310, y2: 370, id: 'ramp-up-2' },
      { x1: 4530, y1: 370, x2: 4810, y2: 560, id: 'ramp-down' },
    ],
    pits: [
      { x1: 700, x2: 1030, y: 678 },
      { x1: 3610, x2: 3830, y: 678 },
    ],
    hazards: [{ x: 4130, y: 340, w: 120, h: 30, kind: 'spikes' }],
    plateGroundY: 470,
    plates: [
      { id: 'A', x: 1968, w: 92 },
      { id: 'B', x: 2438, w: 92 },
    ],
    gate: { x: 2140, y: 210, w: 34, h: 260, housingY: 188 },
    hook: { x: 3720, y: 195, beamY: 132, beamX1: 3598, beamX2: 3842 },
    signs: [
      {
        x: 156,
        y: 418,
        w: 226,
        lines: ['Вишнёвая тропа', 'Целостность: 100%'],
      },
      {
        x: 560,
        y: 420,
        w: 220,
        lines: ['Вишнёвый мостик', 'Идите вдвоём, без прыжков'],
      },
      {
        x: 1720,
        y: 296,
        w: 232,
        lines: ['Плиты держат ворота', 'Один стоит — второй везёт торт'],
      },
      {
        x: 2856,
        y: 292,
        w: 212,
        lines: ['Наклонная доска', 'Держите равновесие!'],
      },
      {
        x: 3290,
        y: 164,
        w: 218,
        lines: ['Крюк: E / Пр. Shift', 'Подвесьте торт и прыгайте'],
      },
      {
        x: 4006,
        y: 166,
        w: 214,
        lines: ['Карамельные шипы!', 'Поднимите торт выше'],
      },
      {
        x: 4840,
        y: 336,
        w: 208,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 10, x2: 360, y1: 286, y2: 272, sag: 24, seed: 11 },
      { x1: 500, x2: 820, y1: 374, y2: 366, sag: 18, seed: 12 },
      { x1: 2540, x2: 2820, y1: 246, y2: 240, sag: 18, seed: 13 },
      { x1: 3860, x2: 4174, y1: 122, y2: 116, sag: 16, seed: 14 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1760, 470],
        p2: [1880, 470],
        cargo: [1810, 446],
        trigger: { minP1X: 1720, minP2X: 1720, minCargoX: 1730 },
        label: 'Мостик и подъём позади',
      },
      {
        p1: [2640, 470],
        p2: [2800, 470],
        cargo: [2720, 446],
        trigger: { minP1X: 2590, minP2X: 2590, minCargoX: 2560 },
        label: 'Ворота пройдены',
      },
      {
        p1: [3380, 370],
        p2: [3540, 370],
        cargo: [3460, 346],
        trigger: { minP1X: 3330, minP2X: 3330, minCargoX: 3340 },
        label: 'Перед крюком',
      },
      {
        p1: [3880, 370],
        p2: [3960, 370],
        cargo: [3920, 346],
        trigger: { minP1X: 3840, minP2X: 3840, minCargoX: 3850 },
        label: 'Крюк позади',
      },
      {
        p1: [4870, 560],
        p2: [5040, 560],
        cargo: [4960, 536],
        trigger: { minP1X: 4815, minP2X: 4815, minCargoX: 4820 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 5050,
      minPlayerX: 4980,
      bannerX: 5060,
      doorX: 5320,
      groundY: 560,
    },
    medals: { gold: 90, silver: 135, bronze: 220 },
    secrets: [{ id: 'cherry-1', x: 2960, y: 370 }],
  };
}

/**
 * Уровень 3. Ночная «Лунная глазурь»: ступеньки, ворота, мостик уже после ворот,
 * подъём к крюку, шипы и длинный спуск к финишу под звёздами.
 */
function createMoonGlaze(): LevelData {
  return {
    id: 'moon-glaze',
    name: 'Лунная глазурь',
    tagline: 'Ночная смена: ступеньки, ворота, мостик, крюк и шипы под звёздами.',
    difficulty: 3,
    theme: {
      sky: ['#1c2157', '#343a86', '#685aa8', '#d59ab7'],
      hillsFar: '#565a9e',
      hillsNear: '#3e3f7c',
      stars: true,
      cloudFill: 'rgba(214, 218, 255, 0.34)',
      cloudShade: 'rgba(142, 140, 220, 0.25)',
      hazeTop: 'rgba(190, 190, 255, 0)',
      hazeBottom: 'rgba(240, 170, 200, 0.28)',
      sun: {
        glow: 'rgba(214, 226, 255, 0.4)',
        ray: 'rgba(200, 208, 255, 0.55)',
        body: '#fff3cf',
        stroke: '#cdbd97',
        face: '#5e557a',
        blush: 'rgba(255, 170, 190, 0.3)',
      },
    },
    width: 5840,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 840, h: 260, kind: 'ground' },
      { x: 640, y: 570, w: 150, h: 290, kind: 'step' },
      { x: 790, y: 540, w: 150, h: 320, kind: 'step' },
      { x: 940, y: 510, w: 150, h: 350, kind: 'step' },
      { x: 1090, y: 510, w: 1404, h: 400, kind: 'plateau' },

      { x: 2502, y: 510, w: 252, h: 16, kind: 'plank', id: 'moon-bridge' },

      { x: 2760, y: 510, w: 300, h: 400, kind: 'bank' },
      { x: 3310, y: 370, w: 270, h: 490, kind: 'plateau' },
      { x: 3650, y: 450, w: 80, h: 18, kind: 'stone', id: 'hook-stone' },
      { x: 3800, y: 370, w: 820, h: 490, kind: 'bank' },

      { x: 4900, y: 560, w: 1100, h: 300, kind: 'ground' },
    ],
    slopes: [
      { x1: 3060, y1: 510, x2: 3310, y2: 370, id: 'ramp-up' },
      { x1: 4620, y1: 370, x2: 4900, y2: 560, id: 'ramp-down' },
    ],
    pits: [
      { x1: 2494, x2: 2765, y: 678 },
      { x1: 3580, x2: 3800, y: 678 },
    ],
    hazards: [{ x: 4210, y: 340, w: 120, h: 30, kind: 'spikes' }],
    plateGroundY: 510,
    plates: [
      { id: 'A', x: 1478, w: 92 },
      { id: 'B', x: 1948, w: 92 },
    ],
    gate: { x: 1650, y: 250, w: 34, h: 260, housingY: 228 },
    hook: { x: 3690, y: 195, beamY: 132, beamX1: 3568, beamX2: 3812 },
    signs: [
      {
        x: 150,
        y: 418,
        w: 226,
        lines: ['Лунная глазурь', 'Ночная смена началась'],
      },
      {
        x: 606,
        y: 362,
        w: 228,
        lines: ['Ступеньки!', 'Прыгайте вдвоём —', 'торт выше'],
      },
      {
        x: 1240,
        y: 296,
        w: 224,
        lines: ['Плиты держат ворота,', 'пока на ней кто-то стоит'],
      },
      {
        x: 2860,
        y: 302,
        w: 212,
        lines: ['Наклонная доска', 'Держите равновесие!'],
      },
      {
        x: 3260,
        y: 164,
        w: 218,
        lines: ['Крюк: E / Пр. Shift', 'Подвесьте торт и прыгайте'],
      },
      {
        x: 3986,
        y: 166,
        w: 214,
        lines: ['Карамельные шипы!', 'Поднимите торт выше'],
      },
      {
        x: 5072,
        y: 332,
        w: 208,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 10, x2: 360, y1: 286, y2: 272, sag: 24, seed: 21 },
      { x1: 2040, x2: 2340, y1: 250, y2: 242, sag: 18, seed: 22 },
      { x1: 3840, x2: 4154, y1: 122, y2: 116, sag: 16, seed: 23 },
      { x1: 4990, x2: 5210, y1: 288, y2: 280, sag: 18, seed: 24 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1190, 510],
        p2: [1350, 510],
        cargo: [1270, 486],
        trigger: { minP1X: 1130, minP2X: 1130, minCargoX: 1150 },
        label: 'Ступеньки покорены',
      },
      {
        p1: [2180, 510],
        p2: [2340, 510],
        cargo: [2260, 486],
        trigger: { minP1X: 2130, minP2X: 2130, minCargoX: 2110 },
        label: 'Ворота пройдены',
      },
      {
        p1: [3380, 370],
        p2: [3540, 370],
        cargo: [3460, 346],
        trigger: { minP1X: 3330, minP2X: 3330, minCargoX: 3340 },
        label: 'Перед крюком',
      },
      {
        p1: [3860, 370],
        p2: [4020, 370],
        cargo: [3940, 346],
        trigger: { minP1X: 3810, minP2X: 3810, minCargoX: 3820 },
        label: 'Крюк позади',
      },
      {
        p1: [4980, 560],
        p2: [5140, 560],
        cargo: [5060, 536],
        trigger: { minP1X: 4920, minP2X: 4920, minCargoX: 4930 },
        label: 'Шипы позади',
      },
    ],
    finish: {
      triggerX: 5320,
      minPlayerX: 5250,
      bannerX: 5330,
      doorX: 5590,
      groundY: 560,
    },
    medals: { gold: 100, silver: 150, bronze: 240 },
    secrets: [{ id: 'moon-1', x: 2400, y: 410 }],
  };
}

/**
 * Уровень 4. «Карамельный лифт»: совместные ворота, лифт на плато,
 * движущаяся платформа над пропастью и три исчезающих блока.
 */
function createCaramelLift(): LevelData {
  return {
    id: 'caramel-lift',
    name: 'Карамельный лифт',
    tagline: 'Утро: общие ворота, лифт, подвижная платформа и тающие блоки.',
    difficulty: 1,
    theme: {
      sky: ['#5aa9e6', '#9fd6ea', '#ffe2b0', '#ffc98f'],
      hillsFar: '#f3c6a0',
      hillsNear: '#dba277',
      cloudFill: 'rgba(255, 246, 232, 0.82)',
      cloudShade: 'rgba(255, 170, 120, 0.25)',
      hazeTop: 'rgba(255, 236, 200, 0)',
      hazeBottom: 'rgba(255, 196, 150, 0.36)',
      sun: {
        glow: 'rgba(255, 220, 150, 0.7)',
        ray: '#ffd07a',
        body: '#ffe89a',
        stroke: '#e2954f',
        face: '#7a3a2a',
        blush: 'rgba(255, 120, 110, 0.4)',
      },
    },
    width: 6400,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1760, h: 260, kind: 'ground' },

      { x: 1760, y: 380, w: 1240, h: 490, kind: 'plateau' },
      { x: 3300, y: 380, w: 600, h: 490, kind: 'bank' },

      { x: 3910, y: 380, w: 80, h: 16, kind: 'stone', id: 'blink-a', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4060, y: 380, w: 80, h: 16, kind: 'stone', id: 'blink-b', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4210, y: 380, w: 80, h: 16, kind: 'stone', id: 'blink-c', blink: { on: 2.6, off: 1.5, phase: 0 } },

      { x: 4320, y: 380, w: 420, h: 490, kind: 'bank' },
      { x: 5000, y: 560, w: 1300, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 4740, y1: 380, x2: 5000, y2: 560, id: 'ramp-down' }],
    pits: [
      { x1: 1555, x2: 1765, y: 678 },
      { x1: 2995, x2: 3305, y: 678 },
      { x1: 3905, x2: 4325, y: 678 },
    ],
    hazards: [{ x: 2740, y: 350, w: 100, h: 30, kind: 'spikes' }],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 620, w: 92 },
      { id: 'B', x: 1120, w: 92 },
    ],
    gate: { x: 860, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'lift-a', x: 1580, y: 600, w: 160, h: 18, kind: 'lift', axis: 'y', travel: -220, period: 9, phase: 0 },
      { id: 'bridge-a', x: 2990, y: 380, w: 140, h: 16, kind: 'platform', axis: 'x', travel: 180, period: 10, phase: 0 },
    ],
    secrets: [{ id: 'caramel-1', x: 2600, y: 280 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Карамельный лифт', 'Новинка: лифт, платформа', 'и тающие блоки'],
      },
      {
        x: 655,
        y: 420,
        w: 220,
        lines: ['Обе плиты сразу —', 'ворота откроются', 'навсегда!'],
      },
      {
        x: 1330,
        y: 420,
        w: 216,
        lines: ['Лифт наверх!', 'Встаньте и ждите'],
      },
      {
        x: 2560,
        y: 176,
        w: 200,
        lines: ['Карамельные шипы!', 'Поднимите торт выше'],
      },
      {
        x: 3020,
        y: 176,
        w: 210,
        lines: ['Подвижная платформа', 'Ждите её у края'],
      },
      {
        x: 3680,
        y: 176,
        w: 214,
        lines: ['Тающие блоки!', 'Перебегайте, пока видны'],
      },
      {
        x: 5120,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 31 },
      { x1: 1860, x2: 2160, y1: 150, y2: 142, sag: 18, seed: 32 },
      { x1: 3340, x2: 3650, y1: 150, y2: 144, sag: 16, seed: 33 },
      { x1: 5060, x2: 5300, y1: 300, y2: 292, sag: 20, seed: 34 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1280, 600],
        p2: [1440, 600],
        cargo: [1360, 576],
        trigger: { minP1X: 1230, minP2X: 1230, minCargoX: 1250 },
        label: 'Ворота открыты',
      },
      {
        p1: [1860, 380],
        p2: [2020, 380],
        cargo: [1940, 356],
        trigger: { minP1X: 1800, minP2X: 1800, minCargoX: 1820 },
        label: 'Лифт наверху',
      },
      {
        p1: [3400, 380],
        p2: [3560, 380],
        cargo: [3480, 356],
        trigger: { minP1X: 3320, minP2X: 3320, minCargoX: 3340 },
        label: 'Платформа позади',
      },
      {
        p1: [4400, 380],
        p2: [4560, 380],
        cargo: [4480, 356],
        trigger: { minP1X: 4340, minP2X: 4340, minCargoX: 4360 },
        label: 'Тающие блоки позади',
      },
      {
        p1: [5120, 560],
        p2: [5280, 560],
        cargo: [5200, 536],
        trigger: { minP1X: 5030, minP2X: 5030, minCargoX: 5050 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 5720,
      minPlayerX: 5650,
      bannerX: 5730,
      doorX: 5980,
      groundY: 560,
    },
    medals: { gold: 85, silver: 130, bronze: 210 },
  };
}

/**
 * Уровень 5. «Вафельная мастерская»: тающие блоки в самом начале, совместные
 * ворота, подвижная платформа, лифт на плато и шипы перед спуском к финишу.
 */
function createWaferWorks(): LevelData {
  return {
    id: 'wafer-works',
    name: 'Вафельная мастерская',
    tagline: 'Тающие блоки, общие ворота, платформа и лифт к шоколадному плато.',
    difficulty: 2,
    theme: {
      sky: ['#7a63c9', '#c986c9', '#ffb3a6', '#ffd9a8'],
      hillsFar: '#e9a9c9',
      hillsNear: '#c780b0',
      cloudFill: 'rgba(255, 238, 240, 0.78)',
      cloudShade: 'rgba(255, 150, 170, 0.26)',
      hazeTop: 'rgba(255, 222, 200, 0)',
      hazeBottom: 'rgba(255, 180, 170, 0.34)',
      sun: {
        glow: 'rgba(255, 214, 170, 0.6)',
        ray: '#ffc98a',
        body: '#ffe2a0',
        stroke: '#e0895a',
        face: '#7a3a2a',
        blush: 'rgba(255, 120, 120, 0.4)',
      },
    },
    width: 6400,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1200, h: 260, kind: 'ground' },

      { x: 1010, y: 600, w: 80, h: 16, kind: 'plank', id: 'wafer-b1', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 1160, y: 600, w: 80, h: 16, kind: 'plank', id: 'wafer-b2', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 1310, y: 600, w: 80, h: 16, kind: 'plank', id: 'wafer-b3', blink: { on: 2.6, off: 1.5, phase: 0 } },

      { x: 1430, y: 600, w: 1170, h: 260, kind: 'ground' },
      { x: 2920, y: 600, w: 680, h: 260, kind: 'ground' },

      { x: 3800, y: 380, w: 800, h: 490, kind: 'plateau' },
      { x: 4860, y: 560, w: 1340, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 4600, y1: 380, x2: 4860, y2: 560, id: 'ramp-down' }],
    pits: [
      { x1: 1005, x2: 1435, y: 678 },
      { x1: 2595, x2: 2925, y: 678 },
      { x1: 3595, x2: 3805, y: 678 },
    ],
    hazards: [{ x: 4250, y: 350, w: 90, h: 30, kind: 'spikes' }],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 1800, w: 92 },
      { id: 'B', x: 2180, w: 92 },
    ],
    gate: { x: 1980, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'wafer-bridge', x: 2590, y: 600, w: 140, h: 16, kind: 'platform', axis: 'x', travel: 200, period: 10, phase: 0 },
      { id: 'wafer-lift', x: 3620, y: 600, w: 160, h: 18, kind: 'lift', axis: 'y', travel: -220, period: 8.5, phase: 0 },
    ],
    secrets: [{ id: 'wafer-1', x: 4500, y: 280 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Вафельная мастерская', 'Тающие блоки — идите в такт!'],
      },
      {
        x: 1470,
        y: 360,
        w: 210,
        lines: ['Тающие блоки', 'Перебегайте, пока видны'],
      },
      {
        x: 1590,
        y: 440,
        w: 200,
        lines: ['Обе плиты сразу —', 'ворота откроются!'],
      },
      {
        x: 3350,
        y: 420,
        w: 214,
        lines: ['Лифт наверх!', 'Встаньте и ждите'],
      },
      {
        x: 4080,
        y: 176,
        w: 200,
        lines: ['Карамельные шипы!', 'Поднимите торт выше'],
      },
      {
        x: 4970,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 41 },
      { x1: 1520, x2: 1800, y1: 286, y2: 278, sag: 18, seed: 42 },
      { x1: 3840, x2: 4154, y1: 150, y2: 144, sag: 16, seed: 43 },
      { x1: 4920, x2: 5160, y1: 300, y2: 292, sag: 20, seed: 44 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1540, 600],
        p2: [1700, 600],
        cargo: [1620, 576],
        trigger: { minP1X: 1450, minP2X: 1450, minCargoX: 1470 },
        label: 'Тающие блоки позади',
      },
      {
        p1: [2310, 600],
        p2: [2460, 600],
        cargo: [2380, 576],
        trigger: { minP1X: 2260, minP2X: 2260, minCargoX: 2270 },
        label: 'Ворота открыты',
      },
      {
        p1: [3010, 600],
        p2: [3160, 600],
        cargo: [3080, 576],
        trigger: { minP1X: 2940, minP2X: 2940, minCargoX: 2960 },
        label: 'Платформа позади',
      },
      {
        p1: [3900, 380],
        p2: [4050, 380],
        cargo: [3970, 356],
        trigger: { minP1X: 3820, minP2X: 3820, minCargoX: 3840 },
        label: 'Лифт наверху',
      },
      {
        p1: [4980, 560],
        p2: [5140, 560],
        cargo: [5060, 536],
        trigger: { minP1X: 4880, minP2X: 4880, minCargoX: 4900 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 5650,
      minPlayerX: 5580,
      bannerX: 5660,
      doorX: 5910,
      groundY: 560,
    },
    medals: { gold: 100, silver: 145, bronze: 230 },
  };
}

/**
 * Уровень 6. «Звёздный экспресс»: ночной лифт, совместные ворота, тающие блоки,
 * подвижная платформа и шипы на финишной прямой.
 */
function createStarExpress(): LevelData {
  return {
    id: 'star-express',
    name: 'Звёздный экспресс',
    tagline: 'Ночь: лифт, общие ворота, тающие блоки, платформа и шипы.',
    difficulty: 3,
    theme: {
      sky: ['#11173f', '#232a6b', '#4a3f8f', '#b487b8'],
      hillsFar: '#4d5095',
      hillsNear: '#35386f',
      stars: true,
      cloudFill: 'rgba(200, 208, 255, 0.3)',
      cloudShade: 'rgba(120, 120, 210, 0.25)',
      hazeTop: 'rgba(180, 190, 255, 0)',
      hazeBottom: 'rgba(230, 160, 200, 0.25)',
      sun: {
        glow: 'rgba(200, 214, 255, 0.4)',
        ray: 'rgba(190, 200, 255, 0.55)',
        body: '#fff3cf',
        stroke: '#cdbd97',
        face: '#5e557a',
        blush: 'rgba(255, 170, 190, 0.3)',
      },
    },
    width: 6200,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1400, h: 260, kind: 'ground' },

      { x: 1400, y: 380, w: 1100, h: 490, kind: 'plateau' },

      { x: 2510, y: 380, w: 80, h: 16, kind: 'stone', id: 'star-b1', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 2660, y: 380, w: 80, h: 16, kind: 'stone', id: 'star-b2', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 2810, y: 380, w: 80, h: 16, kind: 'stone', id: 'star-b3', blink: { on: 2.6, off: 1.5, phase: 0 } },

      { x: 2920, y: 380, w: 480, h: 490, kind: 'bank' },
      { x: 3700, y: 380, w: 400, h: 490, kind: 'bank' },
      { x: 4360, y: 560, w: 1740, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 4100, y1: 380, x2: 4360, y2: 560, id: 'ramp-down' }],
    pits: [
      { x1: 1195, x2: 1405, y: 678 },
      { x1: 2505, x2: 2925, y: 678 },
      { x1: 3395, x2: 3705, y: 678 },
    ],
    hazards: [{ x: 4880, y: 530, w: 120, h: 30, kind: 'spikes' }],
    plateGroundY: 380,
    plates: [
      { id: 'A', x: 1750, w: 92 },
      { id: 'B', x: 2130, w: 92 },
    ],
    gate: { x: 1920, y: 120, w: 34, h: 260, housingY: 98, mode: 'both', latch: true },
    movers: [
      { id: 'star-lift', x: 1220, y: 600, w: 160, h: 18, kind: 'lift', axis: 'y', travel: -220, period: 8, phase: 0 },
      { id: 'star-bridge', x: 3390, y: 380, w: 140, h: 16, kind: 'platform', axis: 'x', travel: 180, period: 9.5, phase: 0 },
    ],
    secrets: [{ id: 'star-1', x: 3980, y: 280 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Звёздный экспресс', 'Лифт, тающие блоки', 'и платформа впереди'],
      },
      {
        x: 1440,
        y: 176,
        w: 220,
        lines: ['Встаньте вдвоём', 'на плиты A и B —', 'ворота откроются!'],
      },
      {
        x: 2580,
        y: 176,
        w: 214,
        lines: ['Тающие блоки!', 'Перебегайте, пока видны'],
      },
      {
        x: 3120,
        y: 176,
        w: 210,
        lines: ['Подвижная платформа', 'Ждите её у края'],
      },
      {
        x: 4420,
        y: 342,
        w: 210,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 51 },
      { x1: 1500, x2: 1800, y1: 150, y2: 142, sag: 18, seed: 52 },
      { x1: 2940, x2: 3240, y1: 150, y2: 144, sag: 16, seed: 53 },
      { x1: 4420, x2: 4660, y1: 300, y2: 292, sag: 20, seed: 54 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1500, 380],
        p2: [1650, 380],
        cargo: [1570, 356],
        trigger: { minP1X: 1420, minP2X: 1420, minCargoX: 1440 },
        label: 'Лифт наверху',
      },
      {
        p1: [2260, 380],
        p2: [2410, 380],
        cargo: [2330, 356],
        trigger: { minP1X: 2200, minP2X: 2200, minCargoX: 2220 },
        label: 'Ворота открыты',
      },
      {
        p1: [3010, 380],
        p2: [3160, 380],
        cargo: [3080, 356],
        trigger: { minP1X: 2940, minP2X: 2940, minCargoX: 2960 },
        label: 'Тающие блоки позади',
      },
      {
        p1: [3800, 380],
        p2: [3950, 380],
        cargo: [3870, 356],
        trigger: { minP1X: 3715, minP2X: 3715, minCargoX: 3730 },
        label: 'Платформа позади',
      },
      {
        p1: [4500, 560],
        p2: [4660, 560],
        cargo: [4580, 536],
        trigger: { minP1X: 4380, minP2X: 4380, minCargoX: 4400 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 5350,
      minPlayerX: 5280,
      bannerX: 5360,
      doorX: 5610,
      groundY: 560,
    },
    medals: { gold: 110, silver: 160, bronze: 250 },
  };
}

/**
 * Уровень 7. «Сахарный ветер»: ветер сдувает и игроков, и торт. Сначала он
 * помогает перескакивать выступы над джемом, потом бьёт в лицо на финишной
 * прямой. В конце — подвижная платформа через яму.
 */
function createSugarWind(): LevelData {
  return {
    id: 'sugar-wind',
    name: 'Сахарный ветер',
    tagline: 'Ветер сдувает торт: держите крепче и прыгайте по выступам над джемом.',
    difficulty: 3,
    theme: {
      sky: ['#f6a26b', '#f9c784', '#ffe3b3', '#ffd2a8'],
      hillsFar: '#e7a07c',
      hillsNear: '#c97a62',
      cloudFill: 'rgba(255, 240, 224, 0.78)',
      cloudShade: 'rgba(255, 150, 110, 0.28)',
      hazeTop: 'rgba(255, 226, 190, 0)',
      hazeBottom: 'rgba(255, 168, 120, 0.4)',
      sun: {
        glow: 'rgba(255, 196, 120, 0.72)',
        ray: '#ffbe6a',
        body: '#ffe29a',
        stroke: '#d98745',
        face: '#7a3524',
        blush: 'rgba(255, 110, 90, 0.42)',
      },
    },
    width: 6700,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1700, h: 260, kind: 'ground' },

      { x: 1600, y: 560, w: 300, h: 24, kind: 'plank' },
      { x: 2100, y: 500, w: 260, h: 24, kind: 'plank' },
      { x: 2560, y: 440, w: 240, h: 24, kind: 'plank' },
      { x: 3000, y: 500, w: 240, h: 24, kind: 'plank' },

      { x: 3300, y: 560, w: 1400, h: 300, kind: 'ground' },
      { x: 5150, y: 560, w: 1500, h: 300, kind: 'ground' },
    ],
    slopes: [],
    pits: [
      { x1: 1495, x2: 3305, y: 678 },
      { x1: 4695, x2: 5155, y: 678 },
    ],
    hazards: [{ x: 5550, y: 530, w: 120, h: 30, kind: 'spikes' }],
    wind: [
      { x1: 1500, y1: 120, x2: 3300, y2: 700, force: 150 },
      { x1: 3700, y1: 280, x2: 4300, y2: 600, force: -120 },
    ],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 620, w: 92 },
      { id: 'B', x: 1120, w: 92 },
    ],
    gate: { x: 860, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'wind-bridge', x: 4710, y: 540, w: 170, h: 16, kind: 'platform', axis: 'x', travel: 290, period: 11, phase: 0 },
    ],
    secrets: [{ id: 'wind-1', x: 2680, y: 360 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Сахарный ветер', 'Ветер сдувает торт.', 'Держите крепче!'],
      },
      {
        x: 655,
        y: 420,
        w: 220,
        lines: ['Обе плиты сразу —', 'ворота откроются', 'навсегда!'],
      },
      {
        x: 1340,
        y: 380,
        w: 220,
        lines: ['Ветер по курсу!', 'Прыгайте по выступам'],
      },
      {
        x: 3740,
        y: 380,
        w: 220,
        lines: ['Встречный ветер!', 'Идите против него'],
      },
      {
        x: 4740,
        y: 342,
        w: 210,
        lines: ['Подвижная платформа', 'Ждите её у края'],
      },
      {
        x: 5460,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [{ x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 41 }],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1280, 600],
        p2: [1440, 600],
        cargo: [1360, 576],
        trigger: { minP1X: 1230, minP2X: 1230, minCargoX: 1250 },
        label: 'Ворота открыты',
      },
      {
        p1: [3400, 560],
        p2: [3560, 560],
        cargo: [3480, 536],
        trigger: { minP1X: 3320, minP2X: 3320, minCargoX: 3340 },
        label: 'Выступы позади',
      },
      {
        p1: [5250, 560],
        p2: [5410, 560],
        cargo: [5330, 536],
        trigger: { minP1X: 5170, minP2X: 5170, minCargoX: 5190 },
        label: 'Платформа позади',
      },
    ],
    finish: {
      triggerX: 5950,
      minPlayerX: 5880,
      bannerX: 5960,
      doorX: 6200,
      groundY: 560,
    },
    medals: { gold: 135, silver: 195, bronze: 290 },
  };
}

/**
 * Уровень 8. «Мятный лабиринт»: два низких узких прохода, где нельзя
 * развернуться с тортом, лифт на плато и исчезающие блоки на выходе.
 */
function createMintMaze(): LevelData {
  return {
    id: 'mint-maze',
    name: 'Мятный лабиринт',
    tagline: 'Узкие проходы под потолком, лифт на плато и тающие блоки.',
    difficulty: 3,
    theme: {
      sky: ['#6fc7b0', '#a8e4d2', '#d9f7e8', '#c4f0dc'],
      hillsFar: '#9ed8c2',
      hillsNear: '#70b89f',
      cloudFill: 'rgba(244, 255, 250, 0.82)',
      cloudShade: 'rgba(120, 200, 180, 0.25)',
      hazeTop: 'rgba(220, 255, 244, 0)',
      hazeBottom: 'rgba(150, 220, 200, 0.36)',
      sun: {
        glow: 'rgba(220, 255, 230, 0.7)',
        ray: '#c7f0d2',
        body: '#fff6c8',
        stroke: '#7fb89a',
        face: '#2f5a4c',
        blush: 'rgba(255, 150, 150, 0.36)',
      },
    },
    width: 6700,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 3300, h: 260, kind: 'ground' },
      { x: 1500, y: 490, w: 700, h: 40, kind: 'stone', id: 'mint-roof-a' },
      { x: 2230, y: 490, w: 720, h: 40, kind: 'stone', id: 'mint-roof-b' },

      { x: 3320, y: 380, w: 1100, h: 490, kind: 'plateau' },
      { x: 3600, y: 270, w: 600, h: 40, kind: 'stone', id: 'mint-roof-c' },

      { x: 4470, y: 380, w: 80, h: 16, kind: 'stone', id: 'mint-b1', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4620, y: 380, w: 80, h: 16, kind: 'stone', id: 'mint-b2', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4770, y: 380, w: 80, h: 16, kind: 'stone', id: 'mint-b3', blink: { on: 2.6, off: 1.5, phase: 0 } },

      { x: 4880, y: 380, w: 400, h: 490, kind: 'bank' },
      { x: 5560, y: 560, w: 1100, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 5280, y1: 380, x2: 5560, y2: 560, id: 'ramp-down' }],
    pits: [
      { x1: 3095, x2: 3325, y: 678 },
      { x1: 4415, x2: 4885, y: 678 },
    ],
    hazards: [{ x: 4250, y: 350, w: 90, h: 30, kind: 'spikes' }],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 620, w: 92 },
      { id: 'B', x: 1120, w: 92 },
    ],
    gate: { x: 860, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'mint-lift', x: 3110, y: 600, w: 170, h: 18, kind: 'lift', axis: 'y', travel: -220, period: 8, phase: 0 },
    ],
    secrets: [{ id: 'mint-1', x: 3900, y: 336 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Мятный лабиринт', 'Узкие проходы и лифт'],
      },
      {
        x: 655,
        y: 420,
        w: 220,
        lines: ['Обе плиты сразу —', 'ворота откроются', 'навсегда!'],
      },
      {
        x: 1330,
        y: 360,
        w: 220,
        lines: ['Пригнитесь!', 'Узкий проход впереди'],
      },
      {
        x: 2560,
        y: 420,
        w: 210,
        lines: ['Лифт наверх!', 'Встаньте и ждите'],
      },
      {
        x: 3660,
        y: 150,
        w: 216,
        lines: ['Ещё один', 'узкий проход'],
      },
      {
        x: 4140,
        y: 240,
        w: 200,
        lines: ['Шипы!', 'Перепрыгните'],
      },
      {
        x: 4420,
        y: 200,
        w: 214,
        lines: ['Тающие блоки!', 'Перебегайте, пока видны'],
      },
      {
        x: 5620,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 51 },
      { x1: 5600, x2: 5900, y1: 300, y2: 290, sag: 18, seed: 52 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1280, 600],
        p2: [1440, 600],
        cargo: [1360, 576],
        trigger: { minP1X: 1230, minP2X: 1230, minCargoX: 1250 },
        label: 'Ворота открыты',
      },
      {
        p1: [2500, 600],
        p2: [2660, 600],
        cargo: [2580, 576],
        trigger: { minP1X: 2440, minP2X: 2440, minCargoX: 2460 },
        label: 'Узкий проход позади',
      },
      {
        p1: [3420, 380],
        p2: [3580, 380],
        cargo: [3500, 356],
        trigger: { minP1X: 3340, minP2X: 3340, minCargoX: 3360 },
        label: 'Лифт наверху',
      },
      {
        p1: [4950, 380],
        p2: [5110, 380],
        cargo: [5030, 356],
        trigger: { minP1X: 4900, minP2X: 4900, minCargoX: 4920 },
        label: 'Тающие блоки позади',
      },
      {
        p1: [5650, 560],
        p2: [5810, 560],
        cargo: [5730, 536],
        trigger: { minP1X: 5580, minP2X: 5580, minCargoX: 5600 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 6050,
      minPlayerX: 5980,
      bannerX: 6060,
      doorX: 6300,
      groundY: 560,
    },
    medals: { gold: 120, silver: 175, bronze: 270 },
  };
}

/**
 * Уровень 9. «Вафельная бездна»: над пропастью с джемом нет земли — только
 * исчезающие блоки, подвижная платформа и тающие ступени наверх.
 */
function createWaferAbyss(): LevelData {
  return {
    id: 'wafer-abyss',
    name: 'Вафельная бездна',
    tagline: 'Исчезающие блоки над пропастью: перебегайте, пока они видны.',
    difficulty: 3,
    theme: {
      sky: ['#3a2a6b', '#5b3f8f', '#a06aa8', '#f0a68a'],
      hillsFar: '#6c4d94',
      hillsNear: '#4a3472',
      stars: true,
      cloudFill: 'rgba(230, 210, 255, 0.32)',
      cloudShade: 'rgba(150, 110, 210, 0.26)',
      hazeTop: 'rgba(220, 200, 255, 0)',
      hazeBottom: 'rgba(255, 160, 170, 0.28)',
      sun: {
        glow: 'rgba(255, 210, 190, 0.5)',
        ray: 'rgba(255, 200, 190, 0.55)',
        body: '#fff0d0',
        stroke: '#d4a98a',
        face: '#5e3f6a',
        blush: 'rgba(255, 150, 160, 0.32)',
      },
    },
    width: 6800,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 1900, h: 260, kind: 'ground' },

      { x: 1760, y: 560, w: 80, h: 16, kind: 'stone', id: 'abyss-b1', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 1910, y: 560, w: 80, h: 16, kind: 'stone', id: 'abyss-b2', blink: { on: 2.6, off: 1.5, phase: -0.9 } },
      { x: 2060, y: 560, w: 80, h: 16, kind: 'stone', id: 'abyss-b3', blink: { on: 2.6, off: 1.5, phase: -1.8 } },

      { x: 2260, y: 540, w: 420, h: 24, kind: 'plank' },
      { x: 3200, y: 500, w: 380, h: 24, kind: 'plank' },

      { x: 3660, y: 460, w: 80, h: 16, kind: 'stone', id: 'abyss-b4', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 3810, y: 420, w: 80, h: 16, kind: 'stone', id: 'abyss-b5', blink: { on: 2.6, off: 1.5, phase: -0.7 } },
      { x: 3960, y: 380, w: 80, h: 16, kind: 'stone', id: 'abyss-b6', blink: { on: 2.6, off: 1.5, phase: -1.4 } },

      { x: 4100, y: 380, w: 650, h: 490, kind: 'bank' },
      { x: 5030, y: 560, w: 1700, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 4750, y1: 380, x2: 5030, y2: 560, id: 'ramp-down' }],
    pits: [{ x1: 1695, x2: 4105, y: 678 }],
    hazards: [{ x: 4550, y: 350, w: 90, h: 30, kind: 'spikes' }],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 620, w: 92 },
      { id: 'B', x: 1120, w: 92 },
    ],
    gate: { x: 860, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'abyss-bridge', x: 2780, y: 520, w: 160, h: 16, kind: 'platform', axis: 'x', travel: 220, period: 10, phase: 0 },
    ],
    secrets: [{ id: 'abyss-1', x: 3390, y: 420 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Вафельная бездна', 'Только исчезающие блоки', 'над джемом'],
      },
      {
        x: 655,
        y: 420,
        w: 220,
        lines: ['Обе плиты сразу —', 'ворота откроются', 'навсегда!'],
      },
      {
        x: 1680,
        y: 360,
        w: 210,
        lines: ['Исчезающие блоки!', 'Перебегайте, пока видны'],
      },
      {
        x: 2440,
        y: 340,
        w: 210,
        lines: ['Подвижная платформа', 'Ждите её у края'],
      },
      {
        x: 3280,
        y: 320,
        w: 210,
        lines: ['Тающие ступени', 'наверх!'],
      },
      {
        x: 4380,
        y: 220,
        w: 210,
        lines: ['Шипы у спуска!', 'Не торопитесь'],
      },
      {
        x: 5120,
        y: 342,
        w: 212,
        lines: ['Финиш уже близко!', 'Несите торт к флажкам'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 61 },
      { x1: 5080, x2: 5360, y1: 300, y2: 292, sag: 20, seed: 62 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1280, 600],
        p2: [1440, 600],
        cargo: [1360, 576],
        trigger: { minP1X: 1230, minP2X: 1230, minCargoX: 1250 },
        label: 'Ворота открыты',
      },
      {
        p1: [2340, 540],
        p2: [2500, 540],
        cargo: [2420, 516],
        trigger: { minP1X: 2280, minP2X: 2280, minCargoX: 2300 },
        label: 'Первый островок',
      },
      {
        p1: [3260, 500],
        p2: [3420, 500],
        cargo: [3340, 476],
        trigger: { minP1X: 3220, minP2X: 3220, minCargoX: 3240 },
        label: 'Платформа позади',
      },
      {
        p1: [4200, 380],
        p2: [4360, 380],
        cargo: [4280, 356],
        trigger: { minP1X: 4120, minP2X: 4120, minCargoX: 4140 },
        label: 'Бездна позади',
      },
      {
        p1: [5130, 560],
        p2: [5290, 560],
        cargo: [5210, 536],
        trigger: { minP1X: 5050, minP2X: 5050, minCargoX: 5070 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 6000,
      minPlayerX: 5930,
      bannerX: 6010,
      doorX: 6250,
      groundY: 560,
    },
    medals: { gold: 140, silver: 200, bronze: 300 },
  };
}

/**
 * Уровень 10, финальный. «Кремовый дворец»: общие кнопки, узкий проход,
 * лифт, шипы, подвижные платформы, встречный ветер, исчезающие блоки
 * и две пропасти с джемом — всё, чему научила кампания.
 */
function createCreamPalace(): LevelData {
  return {
    id: 'cream-palace',
    name: 'Кремовый дворец',
    tagline: 'Финал: кнопки вдвоём и все механики сразу — лифт, ветер, блоки, пропасти.',
    difficulty: 3,
    theme: {
      sky: ['#2a1a52', '#4a2a7a', '#8a4a9a', '#f2b07a'],
      hillsFar: '#6a4690',
      hillsNear: '#432a66',
      stars: true,
      cloudFill: 'rgba(255, 224, 240, 0.34)',
      cloudShade: 'rgba(180, 110, 200, 0.26)',
      hazeTop: 'rgba(255, 214, 240, 0)',
      hazeBottom: 'rgba(255, 176, 130, 0.34)',
      sun: {
        glow: 'rgba(255, 214, 150, 0.62)',
        ray: 'rgba(255, 206, 140, 0.6)',
        body: '#ffe6a8',
        stroke: '#d99a5a',
        face: '#5a2f4a',
        blush: 'rgba(255, 140, 150, 0.36)',
      },
    },
    width: 7600,
    spawn: {
      p1: [280, 600],
      p2: [460, 600],
      cargo: [370, 576],
    },
    solids: [
      { x: -200, y: 600, w: 2100, h: 260, kind: 'ground' },
      { x: 1280, y: 490, w: 620, h: 40, kind: 'stone', id: 'palace-roof' },

      { x: 2140, y: 380, w: 900, h: 490, kind: 'plateau' },
      { x: 3420, y: 380, w: 520, h: 490, kind: 'bank' },

      { x: 3980, y: 380, w: 80, h: 16, kind: 'stone', id: 'palace-b1', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4130, y: 380, w: 80, h: 16, kind: 'stone', id: 'palace-b2', blink: { on: 2.6, off: 1.5, phase: 0 } },
      { x: 4280, y: 380, w: 80, h: 16, kind: 'stone', id: 'palace-b3', blink: { on: 2.6, off: 1.5, phase: 0 } },

      { x: 4460, y: 380, w: 640, h: 490, kind: 'bank' },
      { x: 5380, y: 560, w: 700, h: 300, kind: 'ground' },
      { x: 6440, y: 560, w: 1160, h: 300, kind: 'ground' },
    ],
    slopes: [{ x1: 5100, y1: 380, x2: 5380, y2: 560, id: 'ramp-down' }],
    pits: [
      { x1: 1895, x2: 2145, y: 678 },
      { x1: 3035, x2: 3425, y: 678 },
      { x1: 3935, x2: 4465, y: 678 },
      { x1: 6075, x2: 6445, y: 678 },
    ],
    hazards: [
      { x: 2700, y: 350, w: 100, h: 30, kind: 'spikes' },
      { x: 5700, y: 530, w: 120, h: 30, kind: 'spikes' },
    ],
    wind: [{ x1: 3440, y1: 120, x2: 3940, y2: 430, force: -140 }],
    plateGroundY: 600,
    plates: [
      { id: 'A', x: 620, w: 92 },
      { id: 'B', x: 1120, w: 92 },
    ],
    gate: { x: 860, y: 340, w: 34, h: 260, housingY: 318, mode: 'both', latch: true },
    movers: [
      { id: 'palace-lift', x: 1930, y: 600, w: 170, h: 18, kind: 'lift', axis: 'y', travel: -220, period: 8, phase: 0 },
      { id: 'palace-bridge-a', x: 3050, y: 360, w: 150, h: 16, kind: 'platform', axis: 'x', travel: 210, period: 10, phase: 0 },
      { id: 'palace-bridge-b', x: 6100, y: 540, w: 160, h: 16, kind: 'platform', axis: 'x', travel: 200, period: 10, phase: 0.3 },
    ],
    secrets: [{ id: 'palace-1', x: 4750, y: 320 }],
    signs: [
      {
        x: 140,
        y: 356,
        w: 230,
        lines: ['Кремовый дворец', 'Финал: всё сразу', 'и кнопки вдвоём'],
      },
      {
        x: 655,
        y: 420,
        w: 220,
        lines: ['Обе плиты сразу —', 'ворота откроются', 'навсегда!'],
      },
      {
        x: 1320,
        y: 360,
        w: 220,
        lines: ['Пригнитесь!', 'Узкий проход впереди'],
      },
      {
        x: 1620,
        y: 420,
        w: 210,
        lines: ['Лифт наверх!', 'Встаньте и ждите'],
      },
      {
        x: 2560,
        y: 176,
        w: 200,
        lines: ['Шипы!', 'Поднимите торт выше'],
      },
      {
        x: 3080,
        y: 176,
        w: 210,
        lines: ['Подвижная платформа', 'Ждите её у края'],
      },
      {
        x: 3470,
        y: 200,
        w: 210,
        lines: ['Встречный ветер!', 'Идите против него'],
      },
      {
        x: 3990,
        y: 200,
        w: 214,
        lines: ['Тающие блоки!', 'Перебегайте, пока видны'],
      },
      {
        x: 5380,
        y: 342,
        w: 212,
        lines: ['Шипы, потом платформа', 'и финиш!'],
      },
    ],
    garlands: [
      { x1: 20, x2: 360, y1: 286, y2: 272, sag: 24, seed: 71 },
      { x1: 2180, x2: 2500, y1: 150, y2: 142, sag: 18, seed: 72 },
      { x1: 4500, x2: 4800, y1: 150, y2: 144, sag: 16, seed: 73 },
      { x1: 6500, x2: 6800, y1: 300, y2: 292, sag: 20, seed: 74 },
    ],
    checkpoints: [
      {
        p1: [280, 600],
        p2: [460, 600],
        cargo: [370, 576],
        trigger: { minP1X: -9999, minP2X: -9999, minCargoX: -9999 },
        label: 'Старт',
      },
      {
        p1: [1280, 600],
        p2: [1440, 600],
        cargo: [1360, 576],
        trigger: { minP1X: 1230, minP2X: 1230, minCargoX: 1250 },
        label: 'Ворота открыты',
      },
      {
        p1: [2300, 380],
        p2: [2460, 380],
        cargo: [2380, 356],
        trigger: { minP1X: 2160, minP2X: 2160, minCargoX: 2180 },
        label: 'Лифт наверху',
      },
      {
        p1: [3500, 380],
        p2: [3660, 380],
        cargo: [3580, 356],
        trigger: { minP1X: 3440, minP2X: 3440, minCargoX: 3460 },
        label: 'Платформа позади',
      },
      {
        p1: [4560, 380],
        p2: [4720, 380],
        cargo: [4640, 356],
        trigger: { minP1X: 4480, minP2X: 4480, minCargoX: 4500 },
        label: 'Тающие блоки позади',
      },
      {
        p1: [5480, 560],
        p2: [5640, 560],
        cargo: [5560, 536],
        trigger: { minP1X: 5400, minP2X: 5400, minCargoX: 5420 },
        label: 'Финишная прямая',
      },
    ],
    finish: {
      triggerX: 7000,
      minPlayerX: 6930,
      bannerX: 7010,
      doorX: 7250,
      groundY: 560,
    },
    medals: { gold: 160, silver: 230, bronze: 340 },
  };
}
