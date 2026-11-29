/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {THEME_STORAGE_KEY, ThemeService} from './theme.service';

describe('ThemeService', () => {
  let systemDark: boolean;
  let listeners: Array<() => void>;
  let html: HTMLElement;
  let doc: Document;

  function fakeDocument(): Document {
    html = document.createElement('html');
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    html.appendChild(meta);
    const media = {
      get matches() {
        return systemDark;
      },
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      removeEventListener: () => undefined
    };
    return {
      documentElement: html,
      defaultView: {matchMedia: () => media},
      querySelector: (sel: string) => html.querySelector(sel)
    } as unknown as Document;
  }

  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    systemDark = false;
    listeners = [];
    doc = fakeDocument();
  });

  afterEach(() => localStorage.removeItem(THEME_STORAGE_KEY));

  it('follows the system by default', () => {
    systemDark = true;
    const service = new ThemeService(doc);
    expect(service.mode).toBe('system');
    expect(html.getAttribute('data-bs-theme')).toBe('dark');
  });

  it('applies a saved choice over the system', () => {
    systemDark = true;
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    new ThemeService(doc);
    expect(html.getAttribute('data-bs-theme')).toBe('light');
  });

  it('saves the picked mode and updates the browser bar colour', () => {
    const service = new ThemeService(doc);
    service.setMode('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(html.getAttribute('data-bs-theme')).toBe('dark');
    expect(html.querySelector('meta')!.getAttribute('content')).toBe('#15202f');
  });

  it('tracks the system while in system mode, and not after a fixed pick', () => {
    const service = new ThemeService(doc);
    systemDark = true;
    listeners.forEach(fn => fn());
    expect(html.getAttribute('data-bs-theme')).toBe('dark');

    service.setMode('light');
    listeners.forEach(fn => fn());
    expect(html.getAttribute('data-bs-theme')).toBe('light');
  });
});
