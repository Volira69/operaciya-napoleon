import { SKINS } from './player';
import type { LevelData } from './types';

export type Medal = 'gold' | 'silver' | 'bronze';

export const MEDAL_LABELS: Record<Medal, string> = {
  gold: 'Золото',
  silver: 'Серебро',
  bronze: 'Бронза',
};

export const MEDAL_RANKS: Record<Medal, number> = { gold: 3, silver: 2, bronze: 1 };

export interface LevelProgress {
  /** Лучшее число звёзд (1–3). */
  stars: number;
  /** Лучшая целостность торта, %. */
  bestIntegrity: number;
  /** Лучшее время прохождения, секунды. */
  bestTime: number;
  /** Найденные на уровне секретные звёзды (их id). */
  secrets: string[];
}

export type CourseProgress = Record<string, LevelProgress>;

export const PROGRESS_STORAGE_KEY = 'operaciya-napoleon-progress-v1';
export const MAX_STARS_PER_LEVEL = 3;

/** Звёзды за прохождение: 3 — почти целый торт, 2 — заметно помят, 1 — донесли как смогли. */
export function starsForIntegrity(integrity: number): 1 | 2 | 3 {
  if (integrity >= 85) return 3;
  if (integrity >= 60) return 2;
  return 1;
}

export function emptyProgress(): CourseProgress {
  return {};
}

function validResult(value: unknown): LevelProgress | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const stars = Number(v.stars);
  const bestIntegrity = Number(v.bestIntegrity);
  const bestTime = Number(v.bestTime);
  if (!Number.isFinite(stars) || stars < 1 || stars > MAX_STARS_PER_LEVEL) return null;
  const secrets = Array.isArray(v.secrets)
    ? Array.from(new Set(v.secrets.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 40))).slice(0, 8)
    : [];
  return {
    stars: Math.round(stars),
    bestIntegrity: Math.max(0, Math.min(100, Number.isFinite(bestIntegrity) ? bestIntegrity : 0)),
    bestTime: Math.max(0, Number.isFinite(bestTime) ? bestTime : 0),
    secrets,
  };
}

/** Загружает прогресс из localStorage. При ошибке возвращает пустой прогресс. */
export function loadProgress(): CourseProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return emptyProgress();
    const out: CourseProgress = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const valid = validResult(value);
      if (valid) out[id] = valid;
    }
    return out;
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: CourseProgress): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Приватный режим или переполненное хранилище: прогресс живёт до перезагрузки.
  }
}

export function clearProgress(): void {
  try {
    window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
  } catch {
    // Хранилище недоступно — очищать нечего.
  }
}

/** Первый уровень открыт всегда; следующий открывается после прохождения предыдущего. */
export function isLevelUnlocked(levels: LevelData[], progress: CourseProgress, index: number): boolean {
  if (index <= 0) return true;
  if (index >= levels.length) return false;
  const prev = levels[index - 1]!;
  return (progress[prev.id]?.stars ?? 0) > 0;
}

/** Самый дальний открытый уровень (для пункта «Начать смену» в меню). */
export function highestUnlockedIndex(levels: LevelData[], progress: CourseProgress): number {
  let best = 0;
  for (let i = 0; i < levels.length; i++) {
    if (isLevelUnlocked(levels, progress, i)) best = i;
  }
  return best;
}

/**
 * Записывает результат забега, оставляя лучшие значения по каждому уровню.
 * Возвращает новый прогресс и признаки улучшения/открытия следующего уровня.
 */
export function recordLevelResult(
  levels: LevelData[],
  progress: CourseProgress,
  levelId: string,
  result: { stars: number; integrity: number; time: number; secrets?: string[] },
): { progress: CourseProgress; improved: boolean; firstClear: boolean; unlockedNext: LevelData | null } {
  const prev = progress[levelId];
  const stars = Math.max(1, Math.min(MAX_STARS_PER_LEVEL, Math.round(result.stars)));
  const found = Array.from(new Set([...(prev?.secrets ?? []), ...(result.secrets ?? [])])).slice(0, 8);
  const next: LevelProgress = prev
    ? {
        stars: Math.max(prev.stars, stars),
        bestIntegrity: Math.max(prev.bestIntegrity, Math.min(100, result.integrity)),
        bestTime: Math.min(prev.bestTime, Math.max(0.01, result.time)),
        secrets: found,
      }
    : {
        stars,
        bestIntegrity: Math.max(0, Math.min(100, result.integrity)),
        bestTime: Math.max(0.01, result.time),
        secrets: found,
      };
  const improved = !prev || next.stars > prev.stars;
  const newProgress: CourseProgress = { ...progress, [levelId]: next };
  const idx = levels.findIndex((l) => l.id === levelId);
  const nextLevel = idx >= 0 && idx + 1 < levels.length ? levels[idx + 1]! : null;
  const unlockedNext =
    nextLevel && !isLevelUnlocked(levels, progress, idx + 1) && isLevelUnlocked(levels, newProgress, idx + 1)
      ? nextLevel
      : null;
  return { progress: newProgress, improved, firstClear: !prev, unlockedNext };
}

export function totalStars(levels: LevelData[], progress: CourseProgress): number {
  return levels.reduce((sum, level) => sum + (progress[level.id]?.stars ?? 0), 0);
}

/** Всего найдено секретных звёзд на всех уровнях. */
export function totalSecrets(levels: LevelData[], progress: CourseProgress): number {
  return levels.reduce((sum, level) => sum + (progress[level.id]?.secrets.length ?? 0), 0);
}

/** Сколько секретных звёзд есть на всех уровнях. */
export function availableSecrets(levels: LevelData[]): number {
  return levels.reduce((sum, level) => sum + (level.secrets?.length ?? 0), 0);
}

/** Лучшая медаль за время: золото, серебро, бронза или null, если медленно. */
export function medalForTime(level: LevelData, seconds: number): Medal | null {
  const m = level.medals;
  if (!m || !Number.isFinite(seconds)) return null;
  if (seconds <= m.gold) return 'gold';
  if (seconds <= m.silver) return 'silver';
  if (seconds <= m.bronze) return 'bronze';
  return null;
}

/** Лучшая из двух медалей (для объединения прогресса). */
export function betterMedal(a: Medal | null, b: Medal | null): Medal | null {
  if (!a) return b;
  if (!b) return a;
  return MEDAL_RANKS[a] >= MEDAL_RANKS[b] ? a : b;
}

/** Медаль по лучшему времени уровня из прогресса. */
export function bestMedalFor(level: LevelData, progress: CourseProgress): Medal | null {
  const p = progress[level.id];
  if (!p) return null;
  return medalForTime(level, p.bestTime);
}

/** id скинов, которые открылись после добавления новых секретных звёзд. */
export function newlyUnlockedSkins(before: number, after: number): string[] {
  return SKINS.filter((skin) => before < skin.secrets && after >= skin.secrets).map((skin) => skin.id);
}

/** Приводит произвольный объект прогресса (например, пришедший по сети) к безопасному виду. */
export function sanitizeProgress(levels: LevelData[], value: unknown): CourseProgress {
  const out: CourseProgress = {};
  if (!value || typeof value !== 'object') return out;
  const source = value as Record<string, unknown>;
  for (const level of levels) {
    const valid = validResult(source[level.id]);
    if (valid) out[level.id] = valid;
  }
  return out;
}

/**
 * Объединяет два прогресса, оставляя лучшие результаты по каждому уровню.
 * Используется в онлайн-игре: гость подмешивает прогресс создателя комнаты к своему.
 */
export function mergeProgress(levels: LevelData[], a: CourseProgress, b: CourseProgress): CourseProgress {
  const out: CourseProgress = {};
  for (const level of levels) {
    const x = a[level.id];
    const y = b[level.id];
    if (!x && !y) continue;
    if (!x) {
      out[level.id] = { ...y! };
    } else if (!y) {
      out[level.id] = { ...x };
    } else {
      const sx = x.secrets ?? [];
      const sy = y.secrets ?? [];
      out[level.id] = {
        stars: Math.max(x.stars, y.stars),
        bestIntegrity: Math.max(x.bestIntegrity, y.bestIntegrity),
        bestTime: Math.min(x.bestTime, y.bestTime),
        secrets: Array.from(new Set([...sx, ...sy])).slice(0, 8),
      };
    }
  }
  return out;
}
