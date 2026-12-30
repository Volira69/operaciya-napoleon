import { emptyControls, type Controls } from './types';

const PREVENT_CODES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyE',
  'KeyR',
  'KeyM',
  'ShiftRight',
]);

/**
 * Клавиатура на одном компьютере: несколько одновременных нажатий,
 * отдельные «только что нажатые» клавиши и защита от прокрутки страницы.
 */
export class Input {
  private readonly down = new Set<string>();
  private readonly just = new Set<string>();
  onFirstGesture: (() => void) | null = null;
  private gestureSeen = false;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('pointerdown', this.handlePointerDown);
  }

  private gesture(): void {
    if (this.gestureSeen) return;
    this.gestureSeen = true;
    this.onFirstGesture?.();
  }

  private handlePointerDown = (): void => {
    this.gesture();
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    const interactive = target?.closest('button, a, input, textarea, select') != null;
    const isActivation = event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space';

    // Не мешаем кнопкам интерфейса работать с клавиатуры.
    if (interactive && isActivation) return;

    if (PREVENT_CODES.has(event.code)) event.preventDefault();
    this.gesture();

    if (event.repeat) return;
    if (!this.down.has(event.code)) this.just.add(event.code);
    this.down.add(event.code);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.down.delete(event.code);
  };

  private handleBlur = (): void => {
    this.down.clear();
  };

  isDown(...codes: string[]): boolean {
    return codes.some((code) => this.down.has(code));
  }

  wasPressed(...codes: string[]): boolean {
    return codes.some((code) => this.just.has(code));
  }

  clearJustPressed(): void {
    this.just.clear();
  }

  /** Снимок состояния клавиш для одного шага симуляции. */
  buildControls(): Controls {
    const c = emptyControls();

    c.p1.left = this.isDown('KeyA');
    c.p1.right = this.isDown('KeyD');
    c.p1.jumpHeld = this.isDown('KeyW', 'Space');
    c.p1.jumpPressed = this.wasPressed('KeyW', 'Space');
    c.p1.grabPressed = this.wasPressed('KeyS');
    c.p1.hookPressed = this.wasPressed('KeyE');

    c.p2.left = this.isDown('ArrowLeft');
    c.p2.right = this.isDown('ArrowRight');
    c.p2.jumpHeld = this.isDown('ArrowUp');
    c.p2.jumpPressed = this.wasPressed('ArrowUp');
    c.p2.grabPressed = this.wasPressed('ArrowDown');
    c.p2.hookPressed = this.wasPressed('ShiftRight');

    return c;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointerdown', this.handlePointerDown);
  }
}
