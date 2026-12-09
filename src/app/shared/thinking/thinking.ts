import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let serial = 0;

/**
 * An answer on its way (voice notes): three grey drops, the outer ones merging into the middle one
 * and parting again, one after the other, like the grey links (drops joining, the metaball look).
 * Drawn in SVG: blurred, then cut at half their opacity, so the drops close to each other merge
 * with a neck. Still (three drops) when motion is reduced.
 */
@Component({
  selector: 'app-thinking',
  template: `
    <svg viewBox="0 0 40 16" aria-hidden="true">
      <defs>
        <filter [id]="filterId" x="-20%" y="-50%" width="140%" height="200%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" />
        </filter>
      </defs>
      <g [attr.filter]="'url(#' + filterId + ')'">
        <circle class="drop drop--left" cx="8" cy="8" r="4.5" />
        <circle class="drop drop--middle" cx="20" cy="8" r="4.5" />
        <circle class="drop drop--right" cx="32" cy="8" r="4.5" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      height: 1lh;
    }

    svg {
      height: var(--icon-size-small);
      overflow: visible;
    }

    // Grey like the links
    .drop {
      fill: var(--color-grey-light);
      transform-box: fill-box;
      transform-origin: center;
    }

    @media (prefers-reduced-motion: no-preference) {
      .drop--left {
        animation: drop-left var(--duration-thinking) ease-in-out infinite;
      }

      .drop--right {
        animation: drop-right var(--duration-thinking) ease-in-out infinite;
      }

      .drop--middle {
        animation: drop-middle var(--duration-thinking) ease-in-out infinite;
      }
    }

    // The left drop goes into the middle one and comes back; then the right one
    @keyframes drop-left {
      0%,
      50%,
      100% {
        transform: none;
      }
      25% {
        transform: translateX(9px) scale(0.8);
      }
    }

    @keyframes drop-right {
      0%,
      50%,
      100% {
        transform: none;
      }
      75% {
        transform: translateX(-9px) scale(0.8);
      }
    }

    // A little bigger as it takes each drop in
    @keyframes drop-middle {
      0%,
      50%,
      100% {
        transform: none;
      }
      25%,
      75% {
        transform: scale(1.15);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
})
export class Thinking {
  /** What it says to a screen reader (e.g. "Answer on its way") */
  readonly label = input.required<string>();

  /** One filter per drawing: several answers can be on their way */
  protected readonly filterId = `thinking-drops-${++serial}`;
}
