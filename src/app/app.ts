import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppHeader } from './layout/app-header/app-header';
import { FluidLinks } from './layout/fluid-links/fluid-links';
import { DesignTokensService } from './core/services/design-tokens.service';
import { GridService } from './core/services/grid.service';
import { DemoScriptService } from './core/services/demo-script.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeader, FluidLinks],
  template: `
    <app-header />
    <main class="app-main">
      <router-outlet />
    </main>
    <app-fluid-links />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss',
})
export class App {
  /** Token values changed in the design system page apply to the whole app, from the start */
  private readonly designTokens = inject(DesignTokensService);

  /** The layout grid fitted to the window width, from the start */
  private readonly grid = inject(GridService);

  /** Scripted demo of the vocal notes: the "next" button of a presentation remote on every page */
  private readonly demo = inject(DemoScriptService);
}
