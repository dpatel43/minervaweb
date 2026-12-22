/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {ReportRun, ReportRunRow} from '../../../pma/data/report-views/report-view';
import {ReportPreviewComponent} from './report-preview.component';

describe('ReportPreviewComponent', () => {
  let fixture: ComponentFixture<ReportPreviewComponent>;
  let component: ReportPreviewComponent;

  const row = (id: number, parentId: number, name: string, values: Record<string, any>, bench: Record<string, any> = {}): ReportRunRow =>
    ({id, parentId, name, accountValues: values, benchmarkValues: bench});

  const show = (run: ReportRun) => {
    fixture = TestBed.createComponent(ReportPreviewComponent);
    component = fixture.componentInstance;
    component.run = run;
    component.fields = [{name: 'BaseTotalRor', type: 'CALCULATED', percent: true}, {name: 'CompositeEndMV', type: 'COMPOSITE', percent: false}];
    component.ngOnChanges();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({declarations: [ReportPreviewComponent], imports: [MineraCommonModule]}).compileComponents();
  });

  it('shows the latest period end first, its rows in tree order, with the layout\'s decimals', () => {
    show({
      reportType: 'HISTORY', criteria: {accountName: 'Growth', resolvedStartDate: '2026-01-01', resolvedEndDate: '2026-02-28', period: 'M'},
      layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'BaseTotalRor', side: 'BENCHMARK'}], percentDecimals: 2},
      history: {exportRows: {
        'M_2026-01-01_2026-01-31': [{...row(1, 0, 'Total', {BaseTotalRor: 1}), startDate: '2026-01-01', endDate: '2026-01-31'}],
        'M_2026-02-01_2026-02-28': [row(3, 1, 'Apple', {BaseTotalRor: -0.5}), row(1, 0, 'Total', {BaseTotalRor: 1.234}, {BaseTotalRor: 1.1}),
          row(2, 1, 'Tech', {})].map(r => ({...r, startDate: '2026-02-01', endDate: '2026-02-28'}))
      }}
    });
    expect(component.periodEnds).toEqual(['M_2026-02-01_2026-02-28', 'M_2026-01-01_2026-01-31']);
    expect(component.periodLabel(component.periodEnds[0])).toBe('2026-02-01 to 2026-02-28');
    expect(component.rows.map(r => `${r.depth}:${r.row.name}`)).toEqual(['0:Total', '1:Apple', '1:Tech']);
    expect(component.columns.map(c => c.label)).toEqual(['Return (%)', 'Benchmark Return (%)']);
    const cells = Array.from(fixture.nativeElement.querySelectorAll('tbody tr:first-child td')).map((td: any) => td.textContent.trim());
    expect(cells).toEqual(['Total', '1.23', '1.10']);
    expect(fixture.nativeElement.querySelector('tbody tr:nth-child(2) td.negative').textContent.trim()).toBe('(0.50)');
    expect(component.summaryLine).toBe('Growth, 2026-01-01 to 2026-02-28, monthly');

    component.pickPeriod('M_2026-01-01_2026-01-31');
    expect(component.rows.length).toBe(1);
  });

  it("shows a summary's columns in each of its periods", () => {
    show({
      reportType: 'SUMMARY', criteria: {accountName: 'Growth', resolvedEndDate: '2026-11-30'},
      layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'CompositeEndMV', side: 'ACCOUNT', label: 'End'}], periods: ['YTD', '1D']},
      summary: {exportRows: [row(1, 0, 'Total', {YTD: {BaseTotalRor: 3, CompositeEndMV: 1000}, '1D': {BaseTotalRor: 0.1}})]}
    });
    expect(component.periodGroups.map(g => g.label)).toEqual(['Year to Date', '1 Day']);
    expect(component.columns.map(c => `${c.period} ${c.label}`)).toEqual(['YTD Return (%)', 'YTD End', '1D Return (%)', '1D End']);
    expect(component.value(component.rows[0].row, component.columns[1])).toBe(1000);
    expect(component.digits(component.columns[1])).toBe('.2-2');
  });
});
