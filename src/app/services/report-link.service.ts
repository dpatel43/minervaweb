/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {TabService} from './tabs/tab.service';
import {ReportDefinition, ReportType} from '../components/home/pma/data/report-views/report-view';

/** The screen each report type opens in: its first tab's URL and title (the menu's names) */
export const REPORT_SCREENS: Record<ReportType, { url: string; title: string }> = {
  SUMMARY: {url: '/home/pma/pmaexport', title: 'Performance Summary'},
  HISTORY: {url: '/home/pma/pma-history', title: 'Performance History'},
  ATTRIBUTION: {url: '/home/pma/attribution', title: 'Performance Attribution'}
};

/** A saved report to open in its screen, with the criteria to run it with (a run-time account filled in) */
export interface ReportLink {
  /** The tab that takes it: its screen's first tab */
  tabUrl: string;
  view: ReportDefinition;
}

/**
 * Runs a saved report in its own screen (Summary, History or Attribution): open() stores the link and opens or switches
 * to the screen's first tab, whose Views menu takes it, opens the view and so retrieves. Kept until taken, so a tab the
 * navigation creates still gets it. Like IborLinkService: a tab's URL can't carry it.
 */
@Injectable({
  providedIn: 'root'
})
export class ReportLinkService {

  private readonly pending = new BehaviorSubject<ReportLink | null>(null);

  constructor(private tabService: TabService) {
  }

  get pending$(): Observable<ReportLink | null> {
    return this.pending.asObservable();
  }

  open(view: ReportDefinition) {
    const screen = REPORT_SCREENS[view.reportType];
    this.pending.next({tabUrl: screen.url, view});
    this.tabService.open(screen.url, screen.title);
  }

  /** The tab with this URL takes the link, once; false when there is none for it */
  take(tabUrl: string): ReportLink | null {
    const link = this.pending.value;
    if (!link || link.tabUrl !== tabUrl) {
      return null;
    }
    this.pending.next(null);
    return link;
  }
}
