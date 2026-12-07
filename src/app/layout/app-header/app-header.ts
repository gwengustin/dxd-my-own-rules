import { ChangeDetectionStrategy, Component, computed, effect, inject, isDevMode, signal } from '@angular/core';
import { Location, UpperCasePipe } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { Icon } from '../../shared/icon/icon';
import { LanguageService } from '../../core/services/language.service';
import { MainNav } from '../main-nav/main-nav';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { Select, SelectOption } from '../../shared/select/select';
import { UserService } from '../../core/services/user.service';
import { UndoService } from '../../core/services/undo.service';
import { VoiceService } from '../../core/services/voice.service';
import { readPreference, writePreference } from '../../core/utils/local-storage';
import { TopLayer } from '../../shared/top-layer/top-layer';

/** Navigation API (Chromium): tells whether there is a page to go back / forward to */
interface NavigationHistory {
  canGoBack: boolean;
  canGoForward: boolean;
}

const navigationHistory = (): NavigationHistory | undefined =>
  (globalThis as { navigation?: NavigationHistory }).navigation;

/**
 * Header: the pages and back / forward (browser history) on the left; undo / redo (edits of the
 * whole app, also Ctrl+Z / Ctrl+Y) and the user menu (company logo: settings, language, voice) on
 * the right.
 */
@Component({
  selector: 'app-header',
  imports: [TopLayer, UpperCasePipe, RouterLink, TranslatePipe, Icon, MainNav, Dropdown, Select],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppHeader {
  protected readonly user = inject(UserService);
  protected readonly language = inject(LanguageService);
  protected readonly history = inject(UndoService);
  protected readonly voices = inject(VoiceService);
  protected readonly location = inject(Location);

  /** Without the Navigation API (Firefox, Safari) the buttons stay enabled */
  protected readonly canGoBack = signal(true);
  protected readonly canGoForward = signal(true);

  /** Development only: the button of the grid is not in the built app */
  protected readonly devMode = isDevMode();
  /** The grid of the layout shown behind the app (class show-grid on <html>), remembered; never in the built app */
  protected readonly grid = signal(this.devMode && readPreference('grid') !== 'off');

  constructor() {
    effect(() => document.documentElement.classList.toggle('show-grid', this.grid()));

    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const history = navigationHistory();
        if (!history) return;
        this.canGoBack.set(history.canGoBack);
        this.canGoForward.set(history.canGoForward);
      });
  }

  /** The English voices of the browser: "UK English Male · en-GB", "Sonia (Natural) · en-GB"… */
  protected readonly voiceOptions = computed<SelectOption[]>(() =>
    this.voices.voices().map((voice) => ({ value: voice.name, label: voiceLabel(voice) })),
  );

  protected toggleGrid(): void {
    this.grid.update((shown) => !shown);
    writePreference('grid', this.grid() ? null : 'off');
  }

}

/** A voice without the name of its maker nor its language in words: "David · en-US" */
function voiceLabel(voice: SpeechSynthesisVoice): string {
  const name = voice.name
    .replace(/^(Microsoft|Google)\s+/, '')
    .replace(/\s+Online \(Natural\)/, ' (Natural)')
    .replace(/\s+-\s+.*$/, '');
  return `${name} · ${voice.lang}`;
}
