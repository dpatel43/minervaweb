/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {DOCUMENT} from '@angular/common';
import {Inject, Injectable, OnDestroy} from '@angular/core';
import {BehaviorSubject} from 'rxjs';

/** What the user picked: a fixed theme, or follow the operating system */
export type ThemeMode = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

/** The browser bar colour (<meta name="theme-color">): the navbar's colour in each theme */
const BAR_COLOURS: Record<Theme, string> = {light: '#1f3a5f', dark: '#15202f'};

/**
 * Light or dark theme. The theme is the data-bs-theme attribute on <html>: Bootstrap switches its components
 * on it and styles.css re-points the app's colour tokens (section 1b). assets/theme-init.js applies the saved
 * choice before the app starts; this service takes over from there, saves the choice in localStorage and, in
 * "system" mode, follows the operating system as it changes.
 */
@Injectable({providedIn: 'root'})
export class ThemeService implements OnDestroy {

  private readonly media: MediaQueryList | null;
  private readonly modeSubject: BehaviorSubject<ThemeMode>;
  readonly mode$;
  private readonly onSystemChange = () => this.apply();

  constructor(@Inject(DOCUMENT) private document: Document) {
    const view = document.defaultView;
    this.media = view?.matchMedia ? view.matchMedia('(prefers-color-scheme: dark)') : null;
    this.modeSubject = new BehaviorSubject<ThemeMode>(ThemeService.readMode());
    this.mode$ = this.modeSubject.asObservable();
    this.media?.addEventListener?.('change', this.onSystemChange);
    this.apply();
  }

  get mode(): ThemeMode {
    return this.modeSubject.value;
  }

  /** The theme in effect: the picked one, or the system's in "system" mode */
  get theme(): Theme {
    const mode = this.mode;
    return mode === 'system' ? (this.media?.matches ? 'dark' : 'light') : mode;
  }

  setMode(mode: ThemeMode): void {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // storage blocked: the choice lasts for this page only
    }
    this.modeSubject.next(mode);
    this.apply();
  }

  ngOnDestroy(): void {
    this.media?.removeEventListener?.('change', this.onSystemChange);
  }

  private apply(): void {
    const theme = this.theme;
    this.document.documentElement.setAttribute('data-bs-theme', theme);
    this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOURS[theme]);
  }

  private static readMode(): ThemeMode {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  }
}
