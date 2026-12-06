import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { LanguageService } from '../services/language.service';
import { localizeData } from '../utils/localized';

/** Thin wrapper around HttpClient so every service resolves URLs the same way. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly language = inject(LanguageService);

  /**
   * The texts written in each language ({ "en": …, "fr": … }) are read in the language of the app;
   * `localize: false` keeps them all (texts shown in the language of the moment, see
   * TranscriptService)
   */
  get<T>(endpoint: string, { localize = true } = {}): Observable<T> {
    const data = this.http.get<T>(`${this.baseUrl}/${endpoint}`);
    return localize ? data.pipe(map((value) => localizeData(value, this.language.active()))) : data;
  }
}
