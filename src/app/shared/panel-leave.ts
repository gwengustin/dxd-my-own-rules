import { signal } from '@angular/core';

/**
 * Closing a side panel: `close` is called at once, so the rail takes its place and the page
 * follows (PanelsLayout); the panel stays shown over them, sliding out to its side (host class
 * is-closing, see _side-panel.scss), until its animation ends. Without animation when motion is
 * reduced.
 *
 *   protected readonly leave = panelLeave(() => this.openChange.emit(false));
 *   host: { '[class.is-closing]': 'leave.leaving()' }
 *   @if (open() || leave.leaving()) { <aside class="panel" (animationend)="leave.animationEnd($event)"> }
 *   @if (!open()) { <button class="rail"> }
 */
export function panelLeave(close: () => void) {
  const leaving = signal(false);
  let fallback: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(fallback);
    leaving.set(false);
  };
  return {
    /** Sliding out, over the rail */
    leaving: leaving.asReadonly(),
    start(): void {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        leaving.set(true);
        clearTimeout(fallback);
        // In case the end of the animation is never told
        fallback = setTimeout(end, 600);
      }
      close();
    },
    /** Slid out, or opened again meanwhile */
    end,
    /** End of an animation in the panel: its own closing ends it (its name prefixed by Angular) */
    animationEnd(event: AnimationEvent): void {
      if (event.target === event.currentTarget && event.animationName.includes('panel-out')) end();
    },
  };
}
