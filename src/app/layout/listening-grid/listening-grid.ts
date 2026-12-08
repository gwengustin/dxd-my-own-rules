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
/** The area of the waves, a half ellipse on the bottom of the window around the button: so far on
 * each side of the button and so high above it, in cells */
const SIDE = 4;
const ABOVE = 2.5;
/** Fading in and out, in seconds */
const FADE_S = 0.35;
/** The moment drawn when still (design system page), in seconds: the voice loud, a wave on its way */
const STILL_T = 1.55;

/**
 * Listening, drawn on the grid of the layout: liquid rises from the bottom of the window, under the
 * button to speak, in waves going out with the voice. The dots of the grid (on the corners of the cells, the
 * grid being fixed to the window like the one of the layout) swell as a wave goes by, joined to
 * their neighbours by necks and to the button itself, drawn behind the real one (one liquid shape:
 * metaballs, an SVG "goo" filter), always a little, more with the voice. The area is a half ellipse
 * on the bottom of the window around the button. Behind the foot of
 * the panel; nothing is drawn when the user prefers less motion. Still: one moment of it, drawn
 * once (and again when its size changes), without moving.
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
      position: absolute;
      inset: 0;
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
  /** One moment of listening, drawn once, without moving (design system page) */
  readonly still = input(false);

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
    // Still: drawn again when its size changes (layout, fonts loaded)
    const resize = new ResizeObserver(() => {
      if (this.still() && this.active()) this.start();
    });
    resize.observe(this.host);
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frame);
      resize.disconnect();
    });
  }

  private start(): void {
    // A still moment does not move: drawn even when the user prefers less motion
    if (!this.still() && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cell = parseFloat(getComputedStyle(this.host).getPropertyValue('--cell-size')) || 32;
    this.blur.set(Math.round(cell / 5));
    this.started = performance.now();
    this.stopped = 0;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame((time) => {
      // Still: as if listening had started that long ago
      if (this.still()) this.started = time - STILL_T * 1000;
      this.draw(time);
    });
  }

  private stop(): void {
    if (this.started && !this.stopped) this.stopped = performance.now();
  }

  private draw(time: number): void {
    const rect = this.host.getBoundingClientRect();
    const context = prepare(this.canvas().nativeElement, rect);
    if (!context) return;

    const style = getComputedStyle(this.host);
    const cell = parseFloat(style.getPropertyValue('--cell-size')) || 32;
    const t = Math.max(0, (time - this.started) / 1000);
    // In and out: the waves rise when listening starts and die down after it
    const fadeIn = Math.min(1, t / FADE_S);
    const fadeOut = this.stopped ? Math.max(0, 1 - (time - this.stopped) / 1000 / FADE_S) : 1;
    if (fadeOut === 0) {
      this.started = 0;
      return;
    }

    // The yellow of the listening button (a canvas cannot use var(): the token read, no fallback)
    const color = style.getPropertyValue('--color-yellow-flag').trim();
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
    // Glued to the bottom of the window (transcript-panel.scss); not after listening, the button
    // being no longer yellow (the liquid left dies down on its own)
    if (!this.stopped) {
      context.beginPath();
      context.roundRect(
        pill.left,
        pill.y - pill.radius,
        pill.right - pill.left,
        rect.height - pill.y + pill.radius,
        [pill.radius, pill.radius, 0, 0],
      );
      context.fill();
    }
    // How far a point is in the area: 0 at the bottom in the middle of the button, 1 on its edge
    const middle = (pill.left + pill.right) / 2;
    const across = (pill.right - pill.left) / 2 + SIDE * cell;
    const high = rect.height - pill.y + pill.radius + ABOVE * cell;
    const inArea = (x: number, y: number) => Math.hypot((x - middle) / across, (rect.height - y) / high);
    // The waves rise from the bottom of the window, under the button: they take this time, in
    // seconds, to go from there to the edge of the area
    const crossing = high / cell / SPEED;
    // Where they come from: a pool on the bottom of the window, wider with the voice, up to the
    // first dots
    const pool = (0.3 + 0.2 * voice(t)) * fadeIn * fadeOut;
    context.beginPath();
    context.ellipse(middle, rect.height, across * pool, high * pool * 0.6, 0, Math.PI, 0);
    context.fill();

    // The dots on the corners of the cells of the window (the grid of the layout)
    const firstX = Math.ceil(rect.left / cell) * cell - rect.left;
    const firstY = Math.ceil(rect.top / cell) * cell - rect.top;
    const columns = Math.floor((rect.width - firstX) / cell) + 1;
    // One row more, under the bottom of the window: their tops join the liquid to it
    const rows = Math.floor((rect.height - firstY) / cell) + 2;
    const radii: number[][] = [];
    for (let row = 0; row < rows; row++) {
      radii.push([]);
      for (let column = 0; column < columns; column++) {
        const x = firstX + column * cell;
        const y = firstY + row * cell;
        const area = inArea(x, y);
        // What the voice was when the wave left the bottom, smaller towards the edge of the area
        const wave = 0.35 + 0.65 * voice(t - area * crossing);
        const level = area >= 1 ? 0 : wave * (1 - area ** 3);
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
      }
    }
    // After listening, nothing behind the button (no longer yellow, it lets the liquid show through)
    if (this.stopped) {
      context.clearRect(pill.left, pill.y - pill.radius, pill.right - pill.left, rect.height - pill.y + pill.radius);
    }
    if (!this.still()) this.frame = requestAnimationFrame((next) => this.draw(next));
  }
}

/** The canvas sized to the host (sharp on every screen) and cleared */
function prepare(canvas: HTMLCanvasElement, rect: DOMRect): CanvasRenderingContext2D | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const ratio = devicePixelRatio || 1;
  const width = Math.round(rect.width * ratio);
  const height = Math.round(rect.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  return context;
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
