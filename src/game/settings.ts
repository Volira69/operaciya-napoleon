import { SKINS } from './player';

/** Настройки игрока: скин, звук, музыка и роль в онлайн-комнате. */
export interface GameSettings {
  skin: string;
  sound: boolean;
  music: boolean;
  /** Кем играет создатель комнаты: 0 — Бублик, 1 — Плюшка. */
  hostSlot: 0 | 1;
}

export const SETTINGS_STORAGE_KEY = 'operaciya-napoleon-settings-v1';

export function defaultSettings(): GameSettings {
  return { skin: 'classic', sound: true, music: true, hostSlot: 0 };
}

export function loadSettings(): GameSettings {
  const base = defaultSettings();
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameSettings> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    const skin = typeof parsed.skin === 'string' && SKINS.some((s) => s.id === parsed.skin) ? parsed.skin : base.skin;
    return {
      skin,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : base.sound,
      music: typeof parsed.music === 'boolean' ? parsed.music : base.music,
      hostSlot: parsed.hostSlot === 1 ? 1 : 0,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Приватный режим: настройки живут до перезагрузки.
  }
}
