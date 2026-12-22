/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {REPORT_SCREENS, ReportLinkService} from './report-link.service';
import {TabService} from './tabs/tab.service';
import {ReportDefinition} from '../components/home/pma/data/report-views/report-view';

describe('ReportLinkService', () => {
  let service: ReportLinkService;
  let tabs: TabService;
  const view = {reportId: 1, name: 'Monthly', reportType: 'ATTRIBUTION', visibility: 'PRIVATE', criteria: {}, layout: {columns: []}} as ReportDefinition;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideRouter([])]});
    service = TestBed.inject(ReportLinkService);
    tabs = TestBed.inject(TabService);
    spyOn(tabs, 'open');
  });

  it("opens the report type's screen and keeps the link for that tab until it is taken", () => {
    service.open(view);
    expect(tabs.open).toHaveBeenCalledWith('/home/pma/attribution', 'Performance Attribution');
    expect(service.take('/home/pma/pma-history')).toBeNull();
    expect(service.take(REPORT_SCREENS.ATTRIBUTION.url)?.view).toBe(view);
    expect(service.take(REPORT_SCREENS.ATTRIBUTION.url)).toBeNull();
  });
});
