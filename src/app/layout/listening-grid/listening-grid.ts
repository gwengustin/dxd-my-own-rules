import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

/** Pace of the voice: one bump per word, about the speed at which they are said (DemoScriptService) */
const WORD_S = 0.33;
/** Speed of the waves, in cells per second */
const SPEED = 12;
/** Reach of the waves, in cells from the button */
const REACH = 10;
/** Fading in and out, in seconds */
const FADE_S = 0.35;

/**
 * Listening, drawn on the grid of the layout: from the button to speak, the dots of the grid (one
 * on each corner of a cell, the grid being fixed to the window like the one of the layout) swell
 * with the voice and the waves go up the panel; close dots melt into one another (metaballs, an
 * SVG "goo" filter). Over the scroll area of the panel, under its foot; nothing is drawn when the
 * user prefers less motion.
 */
@Component({
  selector: 'app-listening-grid',
  template: `
    <svg class="filter" aria-hidden="true">
      <filter [attr.id]="filterId">
        <feGaussianBlur in="SourceGraphic" [attr.stdDeviation]="blur()" />
        <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" />
      </filter>
    </svg>
    <canvas #canvas [style.filter]="'url(#' + filterId + ')'"></canvas>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      // The waves fade towards the top of the panel
      mask-image: linear-gradient(to top, black 40%, transparent);
    }

    .filter {
      position: absolute;
      width: 0;
      height: 0;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class ListeningGrid {
  /** Listening: the waves start, and fade out when it ends */
  readonly active = input(false);
  /** The button the voice comes from */
  readonly origin = input<HTMLElement | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly filterId = `listening-goo-${Math.random().toString(36).slice(2, 8)}`;
  /** The blur of the goo filter, a fifth of a cell */
  protected readonly blur = signal(6);

  private frame = 0;
  private started = 0;
  private stopped = 0;

  constructor() {
    effect(() => {
      const active = this.active();
      untracked(() => (active ? this.start() : this.stop()));
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  private start(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cell = parseFloat(getComputedStyle(this.host).getPropertyValue('--cell-size')) || 32;
    this.blur.set(Math.round(cell / 5));
    this.started = performance.now();
    this.stopped = 0;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  private stop(): void {
    if (this.started && !this.stopped) this.stopped = performance.now();
  }

  private draw(time: number): void {
    const canvas = this.canvas().nativeElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    const rect = this.host.getBoundingClientRect();
    const ratio = devicePixelRatio || 1;
    const width = Math.round(rect.width * ratio);
    const height = Math.round(rect.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);

    const style = getComputedStyle(this.host);
    const cell = parseFloat(style.getPropertyValue('--cell-size')) || 32;
    const t = (time - this.started) / 1000;
    // In and out: the waves rise when listening starts and die down after it
    const fadeIn = Math.min(1, t / FADE_S);
    const fadeOut = this.stopped ? Math.max(0, 1 - (time - this.stopped) / 1000 / FADE_S) : 1;
    if (fadeOut === 0) {
      this.started = 0;
      return;
    }

    // The voice comes from the button (else from the bottom of the panel, in the middle)
    const button = this.origin()?.getBoundingClientRect();
    const originX = button ? button.left + button.width / 2 - rect.left : rect.width / 2;
    const originY = button ? button.top + button.height / 2 - rect.top : rect.height;

    context.fillStyle = style.getPropertyValue('--color-error').trim() || '#c4271b';
    // The dots on the corners of the cells of the window (the grid of the layout)
    const firstX = Math.ceil(rect.left / cell) * cell - rect.left;
    const firstY = Math.ceil(rect.top / cell) * cell - rect.top;
    for (let y = firstY; y <= rect.height; y += cell) {
      for (let x = firstX; x <= rect.width; x += cell) {
        const distance = Math.hypot(x - originX, y - originY) / cell;
        if (distance > REACH) continue;
        // What the voice was when the wave left the button, smaller further away
        const level = voice(t - distance / SPEED) * (1 - distance / REACH);
        const radius = cell * 0.85 * level * fadeIn * fadeOut;
        if (radius < 1) continue;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    this.frame = requestAnimationFrame((next) => this.draw(next));
  }
}

/** The loudness of the voice at time t (seconds): a bump per word, some louder than others */
function voice(t: number): number {
  if (t < 0) return 0;
  const word = Math.floor(t / WORD_S);
  const within = (t % WORD_S) / WORD_S;
  const loudness = 0.55 + 0.45 * random(word);
  return 0.25 + 0.75 * loudness * Math.sin(Math.PI * within) ** 2;
}

/** The same number between 0 and 1 for the same word */
function random(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
