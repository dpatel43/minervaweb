/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';

import {of, Subject} from 'rxjs';
import {PmaExportService} from '../../services/pmaexport/pma-export.service';
import {DEFAULT_HISTORY_COLUMNS, DEFAULT_METRICS, drillPeriod, PmaHistoryComponent} from './pma-history.component';
import {ReportColumn} from '../../data/report-views/report-view';

/** The Default view's portfolio metrics by their keys before views (bmv, return, ...), in order */
const metricKeys = () => DEFAULT_HISTORY_COLUMNS.filter(c => c.side === 'ACCOUNT')
  .map(c => DEFAULT_METRICS.find(m => m.field === c.field)!.oldKey);
const METRIC_COUNT = DEFAULT_METRICS.length;
import {IborLinkService} from '../../../../../services/ibor-link.service';
import {provideRouter} from '@angular/router';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {PmaReturnChartsComponent} from '../return-charts/pma-return-charts.component';

import {ReportViewsMenuComponent} from '../report-views/report-views-menu.component';
import {ReportColumnChooserComponent} from '../report-views/report-column-chooser.component';
describe('PmaHistoryComponent', () => {
  let component: PmaHistoryComponent;
  let fixture: ComponentFixture<PmaHistoryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Not standalone: declared here with the modules PmaModule gives it
      declarations: [PmaHistoryComponent, PmaReturnChartsComponent, ReportViewsMenuComponent, ReportColumnChooserComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), provideNoopAnimations()]
    })
      .compileComponents();

    localStorage.removeItem('minerva.pmaHistory.percentDecimals');
    localStorage.removeItem('minerva.pmaHistory.hiddenColumns');
    localStorage.removeItem('minerva.pmaHistory.layout');
    localStorage.removeItem('minerva.pmaHistory.columnWidths');
    fixture = TestBed.createComponent(PmaHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sends the chosen benchmark, or none, and never the account itself', () => {
    const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaHistory').and.returnValue(of({exportRows: {}} as any));
    const fill = (benchmarkId?: number) => component.exportForm.patchValue({
      account: {id: 100010}, profile: {id: 3}, start: new Date(2025, 10, 20), end: new Date(2026, 10, 20),
      benchmark: benchmarkId ? {id: benchmarkId} : null
    });
    fill();
    component.onSubmit();
    expect(spy.calls.mostRecent().args[0].benchmarkId).toBe(0);
    fill(100009);
    component.onSubmit();
    expect(spy.calls.mostRecent().args[0].benchmarkId).toBe(100009);
    fill(100010);
    expect(component.exportForm.hasError('sameAccount')).toBeTrue();
    component.onSubmit();
    expect(spy.calls.count()).toBe(2);
  });

  it('filters securities by default, so they are not read, and sends them when the box is cleared', () => {
    const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaHistory').and.returnValue(of({exportRows: {}} as any));
    component.exportForm.patchValue({account: {id: 100010}, profile: {id: 3}, start: new Date(2025, 10, 20), end: new Date(2026, 10, 20)});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#filterSecurities').checked).toBeTrue();
    component.onSubmit();
    expect(spy.calls.mostRecent().args[0].filterSecurities).toBeTrue();

    component.exportForm.patchValue({filterSecurities: false});
    component.onSubmit();
    expect(spy.calls.mostRecent().args[0].filterSecurities).toBeFalse();
  });

  it('leaves the Benchmark columns out of a report for the account alone, in the table, the chooser and the export', () => {
    const total = {id: 0, parentId: -1, name: 'Total', startDate: '2026-08-01', endDate: '2026-08-31',
      accountValues: {BaseTotalRor: 1}, benchmarkValues: {BaseTotalRor: 2}};
    spyOn(TestBed.inject(PmaExportService), 'runPmaHistory').and.returnValue(of({exportRows: {'2026-08-31': [total]}} as any));
    const retrieve = (benchmark: object | null) => {
      component.exportForm.patchValue({account: {id: 100010}, benchmark, profile: {id: 3}, start: new Date(2025, 10, 20), end: new Date(2026, 10, 20)});
      component.onSubmit();
      fixture.detectChanges();
    };
    const benchmarkColumns = () => component.displayedColumns.filter(c => c.startsWith('benchmark-')).length;
    retrieve({id: 100009, displayValue: 'S&P 500'});
    component.onColumnsChange(component.layoutColumns.filter(c => !(c.side === 'BENCHMARK' && c.field === 'CompositeBeginMV')));
    component.onFilterChange('benchmark-BaseTotalRor', '>100');
    component.onSortChange({active: 'benchmark-BaseTotalRor', direction: 'desc'});
    expect(benchmarkColumns()).toBe(METRIC_COUNT - 1);
    expect(component.visibleRows).toBe(0);

    retrieve(null);
    expect(benchmarkColumns()).toBe(0);
    expect(component.groupColumns).toEqual(['group-info', 'group-account']);
    expect(component.visibleRows).withContext('no unseen filter').toBe(1);
    expect(component.sort.active).toBe('');
    const exported = component.buildExport({scope: 'all', format: 'csv'});
    expect(exported.columns.some(c => c.group === 'Benchmark')).toBeFalse();
    expect(exported.details).toContain(['Benchmark', 'None']);

    retrieve({id: 100009, displayValue: 'S&P 500'});
    expect(benchmarkColumns()).withContext('the hidden column is remembered').toBe(METRIC_COUNT - 1);
  });

  it('clears the last results when Retrieve runs, so a failed request leaves nothing old on the page', () => {
    const service = TestBed.inject(PmaExportService);
    const total = {id: 0, parentId: -1, name: 'Total', startDate: '2026-08-01', endDate: '2026-08-31',
      accountValues: {BaseTotalRor: 0.01}, benchmarkValues: {}};
    const spy = spyOn(service, 'runPmaHistory').and.returnValue(of({exportRows: {'2026-08-31': [total]}, warnings: ['old']} as any));
    component.exportForm.patchValue({account: {id: 100010}, profile: {id: 3}, start: new Date(2025, 10, 20), end: new Date(2026, 10, 20)});
    component.onSubmit();
    expect(component.dataSource).toBeTruthy();
    expect(component.totalRows).toBe(1);

    const pending = new Subject<any>();
    spy.and.returnValue(pending);
    component.onSubmit();
    fixture.detectChanges();
    expect(component.dataSource).toBeNull();
    expect(component.drillLevels).toEqual([]);
    expect(component.warnings).toEqual([]);
    expect(component.selectedRow).toBeNull();
    expect(fixture.nativeElement.querySelector('.results-empty').textContent).toContain('Retrieving');

    // a failed call ends with no data (the HTTP interceptor shows the API's error on the page)
    pending.complete();
    fixture.detectChanges();
    expect(component.dataSource).toBeNull();
    expect(fixture.nativeElement.querySelector('.results-empty').textContent).toContain('select Retrieve');
  });

  describe('rows', () => {
    const row = (id: number, parentId: number, name: string, securityId?: number) =>
      ({id, parentId, name, securityId, startDate: '2026-08-01', endDate: '2026-08-31', accountValues: {}, benchmarkValues: {}});
    const names = () => [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-row .tree-cell span')]
      .map((s: HTMLElement) => s.textContent.trim());
    const rowKindButton = (label: string): HTMLButtonElement =>
      fixture.nativeElement.querySelector(`button.row-kind-toggle[aria-label="${label}"]`);

    beforeEach(() => {
      (component as any).convertResponse({
        exportRows: {
          '2026-08-31': [row(0, -1, 'Total'), row(1, 0, 'Equities'), row(2, 1, 'Apple', 101), row(3, 1, 'Microsoft', 102),
            row(4, 0, 'Cash'), row(5, 4, 'USD Cash', 103)]
        }
      });
      fixture.detectChanges();
    });

    it('shows every row expanded', () => {
      expect(names()).toEqual(['Total', 'Equities', 'Apple', 'Microsoft', 'Cash', 'USD Cash']);
    });

    it('collapses and expands a row from its toggle', () => {
      const toggle = () => {
        fixture.nativeElement.querySelector('button[aria-label="Toggle Equities"]').click();
        fixture.detectChanges();
      };
      toggle();
      expect(names()).toEqual(['Total', 'Equities', 'Cash', 'USD Cash']);
      toggle();
      expect(names()).toEqual(['Total', 'Equities', 'Apple', 'Microsoft', 'Cash', 'USD Cash']);
    });

    it('hides and shows security and category rows, keeping a row the user collapsed collapsed', () => {
      fixture.nativeElement.querySelector('button[aria-label="Toggle Cash"]').click();
      fixture.detectChanges();

      rowKindButton('Security rows').click();
      fixture.detectChanges();
      expect(names()).toEqual(['Total', 'Equities', 'Cash']);

      rowKindButton('Security rows').click();
      rowKindButton('Category rows').click();
      fixture.detectChanges();
      expect(names()).toEqual(['Total', 'Apple', 'Microsoft', 'USD Cash']);

      rowKindButton('Category rows').click();
      fixture.detectChanges();
      expect(names()).toEqual(['Total', 'Equities', 'Apple', 'Microsoft', 'Cash']);
    });

    it('keeps the DOM of rows that stay when other rows are hidden', () => {
      const apple = () => [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-row')]
        .find((r: HTMLElement) => r.textContent.includes('Apple'));
      const before = apple();
      rowKindButton('Category rows').click();
      fixture.detectChanges();
      expect(apple()).toBe(before);
    });
  });

  describe('charts', () => {
    const row = (id: number, parentId: number, name: string, ror: number, endDate: string) =>
      ({id, parentId, name, startDate: '2026-08-01', endDate, accountValues: {BaseTotalRor: ror}, benchmarkValues: {}});
    const periodTree = (end: string, total: number, equities: number, cash: number) =>
      [row(0, -1, 'Total', total, end), row(1, 0, 'Equities', equities, end), row(2, 0, 'Cash', cash, end)];

    beforeEach(() => {
      (component as any).convertResponse({
        exportRows: {
          '2026-08-31': periodTree('2026-08-31', 0.01, 0.02, -0.001),
          '2026-09-30': periodTree('2026-09-30', -0.02, -0.03, 0.002)
        }
      });
      fixture.detectChanges();
    });

    it('charts the latest period\'s root by default, with every period\'s return', () => {
      expect(component.chartPeriods.map(p => p.key)).toEqual(['2026-08-31', '2026-09-30']);
      expect(component.chartPeriods[0].short).toBe('Aug 31');
      expect(component.chartPeriods[0].axisLines).toBeUndefined();
      expect(component.chartPeriods[0].label).toBe('Aug 1, 2026 – Aug 31, 2026');
      expect(component.chartPeriod).toBe('2026-09-30');
      expect(component.selectedKey).toBe('2026-09-30|0');
      expect(component.selectedRow.pmaExportRow.accountValues['2026-08-31'].BaseTotalRor).toBe(0.01);
      expect(component.selectedRow.children.map(c => c.name)).toEqual(['Equities', 'Cash']);
      expect(fixture.nativeElement.querySelector('app-pma-return-charts')).toBeTruthy();
    });

    it('charts a clicked row with its period, and follows the chart\'s period', () => {
      component.selectRow({key: '2026-08-31|2', name: 'Cash', level: 1, expandable: false,
        pmaExportRow: {id: 2} as any});
      expect(component.selectedRow.name).toBe('Cash');
      expect(component.selectedParent.name).toBe('Total');
      expect(component.chartPeriod).toBe('2026-08-31');

      component.onChartPeriodChange('2026-09-30');
      expect(component.selectedKey).toBe('2026-09-30|2');
    });

    it('gives the charts the benchmark\'s return of every period too', () => {
      const withBench = (end: string, total: number, bench: number) =>
        periodTree(end, total, 0.02, -0.001).map(r => ({...r, benchmarkValues: r.id === 0 ? {BaseTotalRor: bench} : {}}));
      (component as any).convertResponse({
        exportRows: {'2026-08-31': withBench('2026-08-31', 0.01, 0.008), '2026-09-30': withBench('2026-09-30', -0.02, -0.015)}
      });
      const bench = component.selectedRow.pmaExportRow.benchmarkValues;
      expect(bench['2026-08-31'].BaseTotalRor).toBe(0.008);
      expect(bench['2026-09-30'].BaseTotalRor).toBe(-0.015);
      expect(component.selectedRow.children[0].pmaExportRow.benchmarkValues['2026-08-31'].BaseTotalRor).toBeUndefined();
    });
  });

  describe('export', () => {
    const row = (id: number, parentId: number, name: string, ror: number, endDate: string) =>
      ({id, parentId, name, startDate: endDate.slice(0, 8) + '01', endDate,
        accountValues: {BaseTotalRor: ror, CompositeBeginWeight: id === 0 ? 100 : 50, CompositeBaseContribution: ror / 4,
          CompositeLocalTotalRor: ror * 2, CompositeLocalContribution: ror / 2,
          CurrencyTotalRor: -ror, CurrencyContribution: -ror / 4,
          CompositeIncomeTotalRor: ror / 4, CompositeIncomeContribution: ror / 16,
          PrincipalTotalRor: ror * 3 / 4, PrincipalContribution: ror * 3 / 16},
        benchmarkValues: {BaseTotalRor: ror / 2, CompositeBaseContribution: ror / 8, CompositeLocalTotalRor: ror}});
    const periodTree = (end: string, total: number, equities: number, cash: number) =>
      [row(0, -1, 'Total', total, end), row(1, 0, 'Equities', equities, end), row(2, 0, 'Cash', cash, end)];

    beforeEach(() => {
      (component as any).convertResponse({
        exportRows: {
          '2026-08-31': periodTree('2026-08-31', 0.01, 0.02, -0.001),
          '2026-09-30': periodTree('2026-09-30', -0.02, -0.03, 0.002)
        }
      });
    });

    it('exports every column, with Portfolio and Benchmark groups', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.title).toBe('Performance History');
      expect(t.columns.length).toBe(component.displayedColumns.length);
      expect(t.columns.find(c => c.key === 'account-BaseTotalRor')).toEqual(jasmine.objectContaining(
        {header: 'Return', group: 'Portfolio', digits: '.4-4'}));
      expect(t.columns.find(c => c.key === 'benchmark-BaseTotalRor')?.group).toBe('Benchmark');
    });

    it('labels weight and return with (%) and shows their values as sent', () => {
      const t = component.buildExport({scope: 'all', format: 'xlsx'});
      expect(t.columns.find(c => c.key === 'account-CompositeBeginWeight')?.percent).toBeTrue();
      expect(t.columns.find(c => c.key === 'account-BaseTotalRor')?.percent).toBeTrue();
      expect(t.columns.find(c => c.key === 'account-CompositeBeginMV')?.percent).toBeFalsy();
      const cash = t.rows.find(r => r.values['name'] === 'Cash');
      expect(cash.values['account-CompositeBeginWeight']).toBe(50);

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Weight (%)');
      expect(text).toContain('Return (%)');
      expect(text).toContain('50.0000');
      expect(text).not.toContain('50.0000%');
    });

    it('shows contribution for the portfolio and benchmark, in percent', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-CompositeBaseContribution')).toEqual(jasmine.objectContaining(
        {header: 'Contribution', group: 'Portfolio', digits: '.4-4', percent: true}));
      expect(t.columns.find(c => c.key === 'benchmark-CompositeBaseContribution')?.group).toBe('Benchmark');
      const equities = t.rows.find(r => r.values['name'] === 'Equities' && r.values['endDate'] === '2026-08-31');
      expect(equities.values['account-CompositeBaseContribution']).toBe(0.005);
      expect(equities.values['benchmark-CompositeBaseContribution']).toBe(0.0025);

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Contribution (%)');
    });

    it('shows local return and local contribution for the portfolio and benchmark, in percent', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-CompositeLocalTotalRor')).toEqual(jasmine.objectContaining(
        {header: 'Local Return', group: 'Portfolio', digits: '.4-4', percent: true}));
      expect(t.columns.find(c => c.key === 'account-CompositeLocalContribution')).toEqual(jasmine.objectContaining(
        {header: 'Local Contribution', group: 'Portfolio', percent: true}));
      expect(t.columns.find(c => c.key === 'benchmark-CompositeLocalTotalRor')?.group).toBe('Benchmark');
      const equities = t.rows.find(r => r.values['name'] === 'Equities' && r.values['endDate'] === '2026-08-31');
      expect(equities.values['account-CompositeLocalTotalRor']).toBe(0.04);
      expect(equities.values['account-CompositeLocalContribution']).toBe(0.01);
      expect(equities.values['benchmark-CompositeLocalTotalRor']).toBe(0.02);
      // Placed after the base return and contribution
      const keys = metricKeys();
      const at = keys.indexOf('contribution');
      expect(keys.slice(at, at + 3)).toEqual(['contribution', 'localReturn', 'localContribution']);

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Local Return (%)');
      expect(text).toContain('Local Contribution (%)');
    });

    it('shows currency return and currency contribution after the local ones, in percent', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-CurrencyTotalRor')).toEqual(jasmine.objectContaining(
        {header: 'Currency Return', group: 'Portfolio', digits: '.4-4', percent: true}));
      expect(t.columns.find(c => c.key === 'account-CurrencyContribution')).toEqual(jasmine.objectContaining(
        {header: 'Currency Contribution', group: 'Portfolio', percent: true}));
      const equities = t.rows.find(r => r.values['name'] === 'Equities' && r.values['endDate'] === '2026-08-31');
      expect(equities.values['account-CurrencyTotalRor']).toBe(-0.02);
      expect(equities.values['account-CurrencyContribution']).toBe(-0.005);
      // the benchmark rows in this data have no currency values
      expect(equities.values['benchmark-CurrencyTotalRor']).toBeNull();
      const keys = metricKeys();
      expect(keys.slice(keys.indexOf('localContribution') + 1, keys.indexOf('localContribution') + 3))
        .toEqual(['currencyReturn', 'currencyContribution']);

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Currency Return (%)');
      expect(text).toContain('Currency Contribution (%)');
    });

    it('shows income and principal return and contribution last, in percent', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-CompositeIncomeTotalRor')).toEqual(jasmine.objectContaining(
        {header: 'Income Return', group: 'Portfolio', digits: '.4-4', percent: true}));
      expect(t.columns.find(c => c.key === 'account-PrincipalContribution')).toEqual(jasmine.objectContaining(
        {header: 'Principal Contribution', group: 'Portfolio', percent: true}));
      const equities = t.rows.find(r => r.values['name'] === 'Equities' && r.values['endDate'] === '2026-08-31');
      // income + principal = the return
      const value = (key: string) => equities.values[key] as number;
      expect(value('account-CompositeIncomeTotalRor') + value('account-PrincipalTotalRor')).toBeCloseTo(value('account-BaseTotalRor'), 12);
      expect(equities.values['account-CompositeIncomeContribution']).toBe(0.00125);
      expect(equities.values['benchmark-CompositeIncomeTotalRor']).toBeNull();
      expect(metricKeys().slice(-4))
        .toEqual(['incomeReturn', 'incomeContribution', 'principalReturn', 'principalContribution']);

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Income Return (%)');
      expect(text).toContain('Principal Contribution (%)');
    });

    it('shows the net of fee return right after the return, blank below the Total', () => {
      const keys = metricKeys();
      expect(keys.slice(keys.indexOf('return'), keys.indexOf('return') + 3)).toEqual(['return', 'netOfFeeReturn', 'contribution']);
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-NetOfFeeTotalRor')).toEqual(jasmine.objectContaining(
        {header: 'Net of Fee Return', group: 'Portfolio', digits: '.4-4', percent: true}));
      const equities = t.rows.find(r => r.values['name'] === 'Equities' && r.values['endDate'] === '2026-08-31');
      expect(equities.values['account-NetOfFeeTotalRor']).toBeNull();

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('Net of Fee Return (%)');
    });

    it('shows the end-of-day flows, income and fees as amounts after the BOD flows', () => {
      const keys = metricKeys();
      const at = keys.indexOf('bodOutflow');
      expect(keys.slice(at + 1, at + 6)).toEqual(['eodInflow', 'eodOutflow', 'incomeReceived', 'incomeCashIn', 'feesPaid']);
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.find(c => c.key === 'account-CompositeEODInflow')).toEqual(jasmine.objectContaining(
        {header: 'EOD Inflow', group: 'Portfolio', digits: '.2-2'}));
      expect(t.columns.find(c => c.key === 'account-CompositeEODInflow')?.percent).toBeFalsy();
      expect(t.columns.find(c => c.key === 'benchmark-CompositeFeesPaid')?.header).toBe('Fees Paid');

      fixture.detectChanges();
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      for (const label of ['EOD Inflow', 'EOD Outflow', 'Income Received', 'Income to Cash', 'Fees Paid']) {
        expect(text).toContain(label);
      }
    });

    it('shows percentages with 4 decimals and amounts with 2', () => {
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.filter(c => c.percent).every(c => c.digits === '.4-4')).toBeTrue();
      expect(t.columns.find(c => c.key === 'account-CompositeBeginMV')?.digits).toBe('.2-2');
      expect(t.columns.find(c => c.key === 'benchmark-CompositeEndMV')?.digits).toBe('.2-2');
    });

    it('changes the decimals of percentage columns from the toolbar, and remembers them', () => {
      fixture.detectChanges();
      const [fewer, more] = fixture.nativeElement.querySelectorAll('app-decimals-control button');
      more.click();
      more.click();
      fixture.detectChanges();
      expect(component.percentDecimals).toBe(6);
      expect(localStorage.getItem('minerva.pmaHistory.percentDecimals')).toBe('6');
      const t = component.buildExport({scope: 'all', format: 'xlsx'});
      expect(t.columns.find(c => c.key === 'account-BaseTotalRor')?.digits).toBe('.6-6');
      expect(t.columns.find(c => c.key === 'account-CompositeBeginMV')?.digits).toBe('.2-2');
      const text = fixture.nativeElement.querySelector('.mat-mdc-table')?.textContent ?? '';
      expect(text).toContain('(0.020000)');

      for (let i = 0; i < 10; i++) {
        fewer.click();
      }
      fixture.detectChanges();
      expect(component.percentDecimals).toBe(0);
      expect(fewer.disabled).toBeTrue();
    });

    it('shows negative numbers in red brackets', () => {
      fixture.detectChanges();
      const negatives = [...fixture.nativeElement.querySelectorAll('td.negative')].map((td: HTMLElement) => td.textContent.trim());
      expect(negatives).toContain('(0.0200)');   // Total return for 2026-09-30
      expect(negatives.every(t => /^\(.*\)$/.test(t))).toBeTrue();
    });

    it('filters weight in percentage points, as shown', () => {
      component.onFilterChange('account-CompositeBeginWeight', '>60');
      const view = component.buildExport({scope: 'view', format: 'csv'});
      expect(view.rows.every(r => r.values['name'] === 'Total')).toBeTrue();
    });

    it('exports the current view with filters and sort, or all data without them', () => {
      component.onFilterChange('name', 'cash');
      component.onSortChange({active: 'endDate', direction: 'desc'});

      const view = component.buildExport({scope: 'view', format: 'xlsx'});
      expect(view.rows.map(r => [r.values['endDate'], r.values['name'], r.level, !!r.context])).toEqual([
        ['2026-09-30', 'Total', 0, true],
        ['2026-09-30', 'Cash', 1, false],
        ['2026-08-31', 'Total', 0, true],
        ['2026-08-31', 'Cash', 1, false]
      ]);
      expect(view.rows[1].values['account-BaseTotalRor']).toBe(0.002);
      expect(view.rows[1].values['benchmark-BaseTotalRor']).toBe(0.001);
      expect(view.details.find(d => d[0] === 'Rows')[1])
        .toBe('Current view, 4 of 6 rows; filters: Name "cash"; sorted by End Date, descending');

      const all = component.buildExport({scope: 'all', format: 'xlsx'});
      expect(all.rows.length).toBe(6);
      expect(all.rows[0].values['endDate']).toBe('2026-08-31');
      expect(all.rows.some(r => r.context)).toBeFalse();
      expect(all.details.find(d => d[0] === 'Rows')[1]).toBe('All data, 6 rows');
    });
  });

  describe('column chooser', () => {
    const row = (id: number, parentId: number, name: string, ror: number) =>
      ({id, parentId, name, startDate: '2026-09-01', endDate: '2026-09-30',
        accountValues: {BaseTotalRor: ror, CompositeEndMV: 100 * (id + 1)}, benchmarkValues: {BaseTotalRor: ror / 2}});

    beforeEach(() => {
      (component as any).convertResponse({
        exportRows: {'2026-09-30': [row(0, -1, 'Total', 0.01), row(1, 0, 'Equities', 0.02), row(2, 0, 'Cash', -0.001)]}
      });
      fixture.detectChanges();
    });

    const headers = () => [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-header-row:not(.group-header-row):not(.filter-row) th')]
      .map((th: HTMLElement) => th.textContent.trim());
    const groupHeaders = () => [...fixture.nativeElement.querySelectorAll('tr.group-header-row th.group-header')]
      .map((th: HTMLElement) => [th.textContent.trim(), th.getAttribute('colspan')]);
    const without = (side: string, field: string) => component.layoutColumns.filter(c => !(c.side === side && c.field === field));

    it('shows the Default view, every metric for both groups, with Name, Start Date and End Date always shown', () => {
      expect(component.displayedColumns.length).toBe(3 + 2 * METRIC_COUNT);
      expect(component.displayedColumns.slice(0, 4)).toEqual(['name', 'startDate', 'endDate', 'account-CompositeBeginMV']);
      expect(headers().slice(0, 5)).toEqual(['Name', 'Start Date', 'End Date', 'BMV', 'EMV']);
    });

    it('hides a metric in one group only, and narrows that group header', () => {
      component.onColumnsChange(without('BENCHMARK', 'CompositeEndMV'));
      fixture.detectChanges();

      expect(component.displayedColumns).toContain('account-CompositeEndMV');
      expect(component.displayedColumns).not.toContain('benchmark-CompositeEndMV');
      expect(component.filterColumns).not.toContain('filter-benchmark-CompositeEndMV');
      expect(groupHeaders()).toEqual([['Portfolio', String(METRIC_COUNT)], ['Benchmark', String(METRIC_COUNT - 1)]]);
      expect(headers().filter(h => h === 'EMV').length).toBe(1);
    });

    it('drops the header of a group with no columns', () => {
      component.onColumnsChange(component.layoutColumns.filter(c => c.side === 'ACCOUNT'));
      fixture.detectChanges();
      expect(component.displayedColumns.some(c => c.startsWith('benchmark-'))).toBeFalse();
      expect(groupHeaders()).toEqual([['Portfolio', String(METRIC_COUNT)]]);
    });

    it('shows the columns in the layout order, a field the profile has beyond the defaults included', () => {
      const columns: ReportColumn[] = [
        {field: 'BaseTotalRor', side: 'ACCOUNT', label: 'Gross'},
        {field: 'CompositeEndMV', side: 'ACCOUNT'},
        {field: 'CompositeBaseAdjustedMarketValue', side: 'BENCHMARK'}
      ];
      component.onColumnsChange(columns);
      fixture.detectChanges();
      expect(component.displayedColumns.slice(3)).toEqual(
        ['account-BaseTotalRor', 'account-CompositeEndMV', 'benchmark-CompositeBaseAdjustedMarketValue']);
      expect(headers().slice(3, 5)).toEqual(['Gross (%)', 'EMV']);
      const start = fixture.nativeElement.querySelector('tr.mat-mdc-header-row:not(.group-header-row):not(.filter-row) th.group-start');
      expect(start.textContent.trim()).toBe('Gross (%)');
    });

    it('exports only the shown columns', () => {
      component.onColumnsChange(without('ACCOUNT', 'CompositeBeginMV').filter(c => c.side === 'ACCOUNT'));
      const t = component.buildExport({scope: 'all', format: 'csv'});
      expect(t.columns.map(c => c.key)).toEqual(component.displayedColumns);
      expect(t.columns.map(c => c.key).slice(0, 4)).toEqual(['name', 'startDate', 'endDate', 'account-CompositeEndMV']);
      expect(t.columns.some(c => c.group === 'Benchmark')).toBeFalse();
    });

    it('drops the filter and sort of a column it hides', () => {
      component.onFilterChange('account-BaseTotalRor', '>0.015');
      component.onSortChange({active: 'account-BaseTotalRor', direction: 'desc'});
      expect(component.visibleRows).toBe(2);

      component.onColumnsChange(without('ACCOUNT', 'BaseTotalRor'));
      expect(component.columnFilters['account-BaseTotalRor']).toBeUndefined();
      expect(component.sort.direction).toBe('');
      expect(component.visibleRows).toBe(3);
    });

    it('remembers the layout, and takes over the columns the old chooser hid', () => {
      component.onColumnsChange(without('ACCOUNT', 'CompositeBeginWeight'));
      expect(TestBed.createComponent(PmaHistoryComponent).componentInstance.displayedColumns).not.toContain('account-CompositeBeginWeight');

      localStorage.removeItem('minerva.pmaHistory.layout');
      localStorage.setItem('minerva.pmaHistory.hiddenColumns', JSON.stringify(['benchmark-bmv', 'account-gone']));
      const again = TestBed.createComponent(PmaHistoryComponent).componentInstance;
      expect(again.displayedColumns.length).toBe(3 + 2 * METRIC_COUNT - 1);
      expect(again.displayedColumns).not.toContain('benchmark-CompositeBeginMV');
      // the old key goes once the layout is saved
      again.onColumnsChange(again.layoutColumns);
      expect(localStorage.getItem('minerva.pmaHistory.hiddenColumns')).toBeNull();
    });

    it('opens a view: its columns, decimals and sort; Default brings the defaults back', () => {
      component.onOpenView({view: {reportType: 'HISTORY', name: 'Returns', layout: {
        columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'BaseTotalRor', side: 'BENCHMARK'}],
        percentDecimals: 2, sortColumn: 'account-BaseTotalRor', sortDirection: 'desc'}} as any, layoutOnly: true});
      fixture.detectChanges();
      expect(component.displayedColumns.slice(3)).toEqual(['account-BaseTotalRor', 'benchmark-BaseTotalRor']);
      expect(component.percentDecimals).toBe(2);
      expect(component.sort).toEqual({active: 'account-BaseTotalRor', direction: 'desc'});

      component.onOpenView({view: null, layoutOnly: false});
      expect(component.displayedColumns.length).toBe(3 + 2 * METRIC_COUNT);
      expect(component.percentDecimals).toBe(4);
    });

    it('captures the form and the layout for Save', () => {
      component.exportForm.patchValue({account: {id: 100010}, benchmark: {id: 100009}, profile: {id: 3},
        start: new Date(2026, 0, 1), end: new Date(2026, 8, 30), period: 'M'});
      component.onColumnsChange([{field: 'BaseTotalRor', side: 'ACCOUNT'}]);
      const state = component.captureView();
      expect(state.criteria).toEqual(jasmine.objectContaining({accountId: 100010, benchmarkId: 100009, profileId: 3, period: 'M',
        startDate: {rule: 'FIXED', date: '2026-01-01'}, endDate: {rule: 'FIXED', date: '2026-09-30'}}));
      expect(state.layout.columns).toEqual([{field: 'BaseTotalRor', side: 'ACCOUNT'}]);
      expect(Object.keys(state.layout.columnWidths!)).toEqual(['name', 'startDate', 'endDate', 'account-BaseTotalRor']);
    });

    it('opening a saved view with its criteria fills in the form and retrieves', () => {
      const run = spyOn(TestBed.inject(PmaExportService), 'runPmaHistory').and.returnValue(of({exportRows: {}} as any));
      component.onOpenView({view: {reportType: 'HISTORY', name: 'Q', layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}]},
        criteria: {accountId: 100010, accountName: 'GROWTH - Growth', profileId: 3, profileName: 'GICS', period: 'Q',
          resolvedStartDate: '2026-01-01', resolvedEndDate: '2026-09-30'}} as any, layoutOnly: false});
      const form = component.exportForm.value;
      expect(form.account).toEqual(jasmine.objectContaining({id: 100010, displayValue: 'GROWTH - Growth'}));
      expect(form.benchmark).toBeNull();
      expect(form.period).toBe('Q');
      expect(form.start.getFullYear()).toBe(2026);
      expect(form.end.getMonth()).toBe(8);
      expect(run).toHaveBeenCalledTimes(1);
      expect(run.calls.mostRecent().args[0].period).toBe('Q');
    });
  });

  describe('drill-down', () => {
    const row = (id: number, parentId: number, name: string, nodePath: string, startDate: string, endDate: string) =>
      ({id, parentId, name, nodePath, startDate, endDate, accountValues: {BaseTotalRor: 0.01}, benchmarkValues: {}});
    const yearTree = (start: string, end: string) => [
      row(0, -1, 'Total', 'ACCOUNT=TOTAL', start, end),
      row(1, 0, 'Information Technology', 'ACCOUNT=TOTAL/GICS_SECTOR=45', start, end)
    ];
    // Ids are numbered per response: the sector is 0 here, so only its path finds it
    const monthTree = (start: string, end: string) => [
      row(0, 1, 'Information Technology', 'ACCOUNT=TOTAL/GICS_SECTOR=45', start, end),
      row(1, -1, 'Total', 'ACCOUNT=TOTAL', start, end)
    ];
    let spy: jasmine.Spy;

    beforeEach(() => {
      spy = spyOn(TestBed.inject(PmaExportService), 'runPmaHistory');
      spy.and.returnValue(of({
        exportRows: {'Y_2025-01-01_2025-12-31': yearTree('2025-01-01', '2025-12-31'),
          'Y_2026-01-01_2026-03-31': yearTree('2026-01-01', '2026-03-31')}, warnings: ['year warning']
      } as any));
      component.exportForm.patchValue({
        account: {id: 100010}, profile: {id: 3}, benchmark: {id: 100009},
        start: new Date(2025, 0, 1), end: new Date(2026, 2, 31), period: 'Y'
      });
      component.onSubmit();
      fixture.detectChanges();
    });

    const flatNode = (key: string) => component.treeControl.dataNodes.find(n => n.key === key);

    it('picks the next finer period that splits the row', () => {
      expect(drillPeriod('C', '2025-01-01', '2026-03-31')).toBe('Y');
      expect(drillPeriod('C', '2026-01-01', '2026-03-31')).toBe('M');
      expect(drillPeriod('Y', '2025-01-01', '2025-12-31')).toBe('M');
      expect(drillPeriod('Q', '2026-01-01', '2026-03-31')).toBe('M');
      expect(drillPeriod('Y', '2026-03-01', '2026-03-31')).toBe('D');
      expect(drillPeriod('M', '2026-03-01', '2026-03-31')).toBe('D');
      expect(drillPeriod('D', '2026-03-02', '2026-03-02')).toBeNull();
      expect(drillPeriod('M', '2026-03-02', '2026-03-02')).toBeNull();
    });

    it('drills a row into months for its dates, keeping account, benchmark and profile, and selects it', () => {
      const sector = flatNode('Y_2025-01-01_2025-12-31|1');
      expect(sector.drillTo).toBe('M');
      expect(component.drillLabel(sector)).toBe('Drill into months');
      expect(fixture.nativeElement.querySelector('.drill-breadcrumb')).toBeNull();

      spy.and.returnValue(of({exportRows: {'M_2025-01-01_2025-01-31': monthTree('2025-01-01', '2025-01-31'),
          'M_2025-02-01_2025-02-28': monthTree('2025-02-01', '2025-02-28')}, warnings: []} as any));
      component.exportForm.patchValue({profile: {id: 99}});
      component.drill(sector);
      fixture.detectChanges();

      const request = spy.calls.mostRecent().args[0];
      expect(request.period).toBe('M');
      expect(request.startDate).toEqual(new Date(2025, 0, 1));
      expect(request.endDate).toEqual(new Date(2025, 11, 31));
      expect([request.accountId, request.benchmarkId, request.profileId]).toEqual([100010, 100009, 3]);
      expect(component.drillLevels.map(l => l.label)).toEqual(['Yearly, Jan 1, 2025 – Mar 31, 2026', 'Monthly, Jan 1 – Dec 31, 2025']);
      expect(component.selectedKey).toBe('M_2025-02-01_2025-02-28|0');
      expect(component.selectedRow.name).toBe('Information Technology');
      expect(component.warnings).toEqual([]);
      expect(fixture.nativeElement.querySelector('.drill-breadcrumb')?.textContent).toContain('Monthly, Jan 1 – Dec 31, 2025');
      expect(component.buildExport({scope: 'all', format: 'csv'}).details).toContain(['Dates', '2025-01-01 to 2025-12-31']);
    });

    it('goes back from the breadcrumb without calling the server, selecting the drilled row', () => {
      spy.and.returnValue(of({exportRows: {'M_2025-01-01_2025-01-31': monthTree('2025-01-01', '2025-01-31')}} as any));
      component.drill(flatNode('Y_2025-01-01_2025-12-31|1'));
      expect(spy.calls.count()).toBe(2);

      component.goToLevel(0);
      fixture.detectChanges();
      expect(spy.calls.count()).toBe(2);
      expect(component.drillLevels.length).toBe(1);
      expect(component.selectedKey).toBe('Y_2025-01-01_2025-12-31|1');
      expect(component.warnings).toEqual(['year warning']);
      expect(fixture.nativeElement.querySelector('.drill-breadcrumb')).toBeNull();
    });

    it('starts a new drill-down on Retrieve', () => {
      spy.and.returnValue(of({exportRows: {'M_2025-01-01_2025-01-31': monthTree('2025-01-01', '2025-01-31')}} as any));
      component.drill(flatNode('Y_2025-01-01_2025-12-31|1'));
      component.onSubmit();
      expect(component.drillLevels.length).toBe(1);
    });

    it('opens IBOR Workspace for a row\'s account and dates, with the security on a security row', () => {
      const open = spyOn(TestBed.inject(IborLinkService), 'open');
      component.exportForm.patchValue({account: {id: 999, displayValue: 'Edited'}});
      component.openInIbor(flatNode('Y_2025-01-01_2025-12-31|1'));
      expect(open).toHaveBeenCalledWith(
        {accountId: 100010, accountName: undefined, startDate: '2025-01-01', endDate: '2025-12-31', securityId: undefined});

      spy.and.returnValue(of({exportRows: {'M_2025-01-01_2025-01-31': [
          row(0, -1, 'Total', 'ACCOUNT=TOTAL', '2025-01-01', '2025-01-31'),
          {...row(1, 0, 'Apple Inc', 'ACCOUNT=TOTAL/SECURITY=1001:L', '2025-01-01', '2025-01-31'), securityId: 1001, longShortCode: 'L'}]}} as any));
      component.drill(flatNode('Y_2025-01-01_2025-12-31|0'));
      component.openInIbor(flatNode('M_2025-01-01_2025-01-31|1'));
      expect(open.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining(
        {accountId: 100010, startDate: '2025-01-01', endDate: '2025-01-31', securityId: 1001}));
    });

    it('offers no drill-down on a single day, but still opens IBOR Workspace', () => {
      spy.and.returnValue(of({exportRows: {'D_2026-03-02_2026-03-02': yearTree('2026-03-02', '2026-03-02')}} as any));
      component.exportForm.patchValue({period: 'D'});
      component.onSubmit();
      expect(flatNode('D_2026-03-02_2026-03-02|1').drillTo).toBeNull();
      fixture.detectChanges();
      const items = [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-row')][1]
        .querySelectorAll('.dropdown-item');
      expect([...items].map((i: HTMLElement) => i.textContent.trim())).toEqual(['Open in IBOR Workspace']);
    });
  });
});
