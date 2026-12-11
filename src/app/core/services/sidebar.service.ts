import { Injectable, signal } from '@angular/core';
import { isDesktop } from '../utils/breakpoints';

/**
 * The side panel on the left is open (desktop): kept here, not in each page (see PanelsLayout), so
 * a panel closed on a page (by its button, or to make room for the transcript) is still closed on
 * the next one, as the transcript stays open (TranscriptService.open).
 */
@Injectable({ providedIn: 'root' })
export class SidebarService {
  readonly open = signal(isDesktop());
}
