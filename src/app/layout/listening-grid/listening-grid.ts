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

/** Pace of the voice: one bump every 0.6 s, slower than the words (a calm movement) */
const WORD_S = 0.6;
/** Speed of the waves, in cells per second */
const SPEED = 5;
/** Reach of the waves, in cells from the edge of the button */
const REACH = 5;
/** Fading in and out, in seconds */
const FADE_S = 0.35;

/**
 * Listening, drawn on the grid of the layout: liquid comes out of the button to speak, in waves
 * going out all around it with the voice. The dots of the grid (on the corners of the cells, the
 * grid being fixed to the window like the one of the layout) swell as a wave goes by, joined to
 * their neighbours by necks and to the button itself, drawn behind the real one (one liquid shape:
 * metaballs, an SVG "goo" filter); on the edge of the area they end in points. Behind the foot of
 * the panel; nothing is drawn when the user prefers less motion.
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
  /** Listening: the waves start, and die down when it ends */
  readonly active = input(false);
  /** The button the liquid comes out of */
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

    const color = style.getPropertyValue('--color-error').trim() || '#c4271b';
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineCap = 'round';

    // The button, drawn in the liquid behind the real one: the dots next to it melt into it, the
    // liquid comes out of it (else a point at the bottom of the panel, in the middle)
    const button = this.origin()?.getBoundingClientRect();
    const pill = button
      ? {
          left: button.left - rect.left,
          right: button.right - rect.left,
          y: button.top + button.height / 2 - rect.top,
          radius: button.height / 2,
        }
      : { left: rect.width / 2, right: rect.width / 2, y: rect.height, radius: 0 };
    context.beginPath();
    context.roundRect(pill.left, pill.y - pill.radius, pill.right - pill.left, 2 * pill.radius, pill.radius);
    context.fill();
    // How far a point is from the edge of the button, in cells (0 on it or inside)
    const fromButton = (x: number, y: number) => {
      const nearest = Math.min(Math.max(x, pill.left + pill.radius), pill.right - pill.radius);
      return Math.max(0, Math.hypot(x - nearest, y - pill.y) - pill.radius) / cell;
    };

    // The dots on the corners of the cells of the window (the grid of the layout)
    const firstX = Math.ceil(rect.left / cell) * cell - rect.left;
    const firstY = Math.ceil(rect.top / cell) * cell - rect.top;
    const columns = Math.floor((rect.width - firstX) / cell) + 1;
    const rows = Math.floor((rect.height - firstY) / cell) + 1;
    const radii: number[][] = [];
    // The corners out of reach: the dots next to them point to them
    const beyond: boolean[][] = [];
    for (let row = 0; row < rows; row++) {
      radii.push([]);
      beyond.push([]);
      for (let column = 0; column < columns; column++) {
        const distance = fromButton(firstX + column * cell, firstY + row * cell);
        beyond[row].push(distance > REACH);
        // What the voice was when the wave left the button, smaller further away
        const level = distance > REACH ? 0 : voice(t - distance / SPEED) * Math.sqrt(1 - distance / REACH);
        const radius = cell * 0.5 * level * fadeIn * fadeOut;
        radii[row].push(radius < 1 ? 0 : radius);
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const radius = radii[row][column];
        if (!radius) continue;
        const x = firstX + column * cell;
        const y = firstY + row * cell;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
        // Joined to its neighbours on the right and below by a neck, thinner than the smaller of
        // the two (the goo filter rounds where they meet: one liquid shape)
        for (const [right, below] of [
          [1, 0],
          [0, 1],
        ]) {
          const other = radii[row + below]?.[column + right];
          if (!other) continue;
          context.lineWidth = Math.min(radius, other) * 1.3;
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x + right * cell, y + below * cell);
          context.stroke();
        }
        // On the edge of the area: a point towards the corner out of reach, as long as the voice is
        // loud (a spike, its base as wide as the dot)
        for (const [right, below] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          if (!beyond[row + below]?.[column + right]) continue;
          const length = radius + cell * 0.9 * (radius / (cell * 0.5));
          context.beginPath();
          context.moveTo(x - below * radius, y + right * radius);
          context.lineTo(x + right * length, y + below * length);
          context.lineTo(x + below * radius, y - right * radius);
          context.closePath();
          context.fill();
        }
      }
    }
    this.frame = requestAnimationFrame((next) => this.draw(next));
  }
}

/** The loudness of the voice at time t (seconds): a bump per beat, some louder than others */
function voice(t: number): number {
  if (t < 0) return 0;
  const beat = Math.floor(t / WORD_S);
  const within = (t % WORD_S) / WORD_S;
  const loudness = 0.55 + 0.45 * random(beat);
  return 0.1 + 0.9 * loudness * Math.sin(Math.PI * within) ** 2;
}

/** The same number between 0 and 1 for the same seed */
function random(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
