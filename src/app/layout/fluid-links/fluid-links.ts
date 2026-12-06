import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { FluidLinkService } from '../../core/services/fluid-link.service';

/**
 * The layer the fluid links are drawn in (FluidLinkService): over the work area and the side
 * panels, under the header and its menus. Never in the way of the mouse.
 */
@Component({
  selector: 'app-fluid-links',
  template: '<svg #svg aria-hidden="true"></svg>',
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: var(--z-raised);
      pointer-events: none;

      @media print {
        display: none;
      }
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FluidLinks {
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');

  constructor() {
    const links = inject(FluidLinkService);
    afterNextRender(() => links.attach(this.svg().nativeElement));
  }
}
