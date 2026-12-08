import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { Icon } from '../icon/icon';

/**
 * The logo of a website (its icon, as the browser shows it in its tab), in its own colours, as big
 * as a vehicle logo. Read through Google's icon service (it finds the icon of any site, even when
 * the site does not put it at /favicon.ico); a shop icon when it cannot be loaded (no network).
 */
@Component({
  selector: 'app-site-logo',
  imports: [Icon],
  template: `
    @if (src() && !failed()) {
      <img class="logo" [src]="src()" alt="" (error)="failed.set(true)" />
    } @else {
      <app-icon name="store" size="xlarge" />
    }
  `,
  styles: `
    :host {
      flex: none;
      display: grid;
      place-items: center;
      width: var(--icon-size-xlarge);
      height: var(--icon-size-xlarge);
    }

    // The icons of the sites are small (16 to 64 px): drawn at most as big as a vehicle logo,
    // with a margin like the one inside the logo pictures, so they stand on the same line
    .logo {
      width: var(--icon-size-large);
      height: var(--icon-size-large);
      object-fit: contain;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
})
export class SiteLogo {
  /** The address of the site */
  readonly url = input.required<string>();

  private readonly host = computed(() => {
    try {
      return new URL(this.url()).hostname;
    } catch {
      return '';
    }
  });

  protected readonly src = computed(() =>
    this.host() ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(this.host())}&sz=64` : '',
  );

  /** Not loaded: the shop icon instead; tried again for another site */
  protected readonly failed = linkedSignal({ source: this.src, computation: () => false });
}
