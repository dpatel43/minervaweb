/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/**
 * Tab URLs. A tab is known by its screen's path, so a second copy of a screen (e.g. two Performance History tabs)
 * gets a matrix parameter on its last segment, "/home/pma/pma-history;copy=2": the router ignores it when
 * matching, so the same screen is shown, but the tab, its kept screen and its assistant context are its own.
 */

const COPY = /;copy=(\d+)$/;

/** A URL segment as the router serialises it: its path plus any matrix parameters ("pma-history;copy=2") */
export function segmentText(segment: { path: string; parameters?: { [name: string]: string } }): string {
  const params = Object.entries(segment.parameters ?? {}).map(([name, value]) => `;${name}=${value}`).join('');
  return segment.path + params;
}

/** The screen a tab shows, without its copy number: "/home/pma/pma-history;copy=2" -> "/home/pma/pma-history" */
export function baseTabUrl(url: string): string {
  return url.replace(COPY, '');
}

/** 2 for "/home/pma/pma-history;copy=2"; undefined for the first tab of a screen */
export function copyNumber(url: string): number | undefined {
  const match = COPY.exec(url);
  return match ? Number(match[1]) : undefined;
}

/** The URL of copy n of a screen */
export function copyTabUrl(baseUrl: string, n: number): string {
  return `${baseTabUrl(baseUrl)};copy=${n}`;
}

/**
 * Screens that can't have a second tab: Field keeps its list and detail in the shared NgRx `field` store, so two
 * tabs would mirror each other.
 */
const SINGLE_TAB_URLS = new Set(['/home/pma/field']);

/** Whether a tab's screen may be opened again in another tab */
export function canCopyTab(url: string): boolean {
  return url.startsWith('/home/') && !SINGLE_TAB_URLS.has(baseTabUrl(url));
}
