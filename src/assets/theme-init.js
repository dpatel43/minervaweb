/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

// Applies the saved theme before the app starts, so a dark-theme user doesn't see a light page first.
// ThemeService (src/app/services/theme/theme.service.ts) takes over once Angular is up; keep the two in step.
(function () {
  var mode = 'system';
  try {
    mode = localStorage.getItem('theme') || 'system';
  } catch (e) {
  }
  var dark = mode === 'dark' || (mode !== 'light' && window.matchMedia
    && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
})();
