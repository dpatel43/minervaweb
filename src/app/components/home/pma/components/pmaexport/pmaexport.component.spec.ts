import {ComponentFixture, TestBed} from '@angular/core/testing';

import {of, Subject} from 'rxjs';
import {By} from '@angular/platform-browser';
import {PmaExportService} from '../../services/pmaexport/pma-export.service';
import {PMAExportComponent} from './pmaexport.component';
import {PmaReturnChartsComponent} from '../return-charts/pma-return-charts.component';
import {provideRouter} from '@angular/router';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';

import {ReportViewsMenuComponent} from '../report-views/report-views-menu.component';
import {ReportColumnChooserComponent} from '../report-views/report-column-chooser.component';
describe('PMAExportComponent', () => {
  let component: PMAExportComponent;
  let fixture: ComponentFixture<PMAExportComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Not standalone: declared here with the modules PmaModule gives it
      declarations: [PMAExportComponent, PmaReturnChartsComponent, ReportViewsMenuComponent, ReportColumnChooserComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), provideNoopAnimations()]
    })
      .compileComponents();
  });

  beforeEach(() => {
    localStorage.removeItem('minerva.pmaExport.percentDecimals');
    localStorage.removeItem('minerva.pmaExport.layout');
    localStorage.removeItem('minerva.pmaExport.columnWidths');
    fixture = TestBed.createComponent(PMAExportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  /** The YTD period's portfolio column, whichever return it shows */
  const ytdIndex = () => component.displayedColumns.findIndex(c => c.startsWith('YTD|account-'));
  const ytdKey = () => component.displayedColumns[ytdIndex()];

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows returns with 4 decimals by default, and remembers a change', () => {
    expect(component.percentDigits).toBe('.4-4');
    component.onPercentDecimalsChange(6);
    expect(component.percentDigits).toBe('.6-6');
    expect(localStorage.getItem('minerva.pmaExport.percentDecimals')).toBe('6');

    const next = TestBed.createComponent(PMAExportComponent).componentInstance;
    expect(next.percentDecimals).toBe(6);
  });

  it('clears the last results when Retrieve runs, so a failed request leaves nothing old on the page', () => {
    const response = {exportRows: [{id: 0, parentId: -1, name: 'Total', accountValues: {YTD: {BaseTotalRor: 2.5}}, benchmarkValues: {}}],
      warnings: ['old']};
    const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
    component.exportForm.patchValue({account: {id: 100010}, profile: {id: 3}, end: new Date(2026, 10, 20)});
    component.onSubmit();
    expect(component.dataSource).toBeTruthy();
    expect(component.warnings).toEqual(['old']);

    const pending = new Subject<any>();
    spy.and.returnValue(pending);
    component.onSubmit();
    fixture.detectChanges();
    expect(component.dataSource).toBeNull();
    expect(component.warnings).toEqual([]);
    expect(component.selectedRow).toBeNull();
    expect(fixture.nativeElement.querySelector('.results-empty').textContent).toContain('Retrieving');

    // a failed call ends with no data (the HTTP interceptor shows the API's error on the page)
    pending.complete();
    fixture.detectChanges();
    expect(component.dataSource).toBeNull();
  });

  describe('benchmark', () => {
    const fill = (benchmarkId?: number) => component.exportForm.patchValue({
      account: {id: 100010, displayValue: 'Growth Equity'}, profile: {id: 3, displayValue: 'Gics'}, end: new Date(2026, 10, 20),
      benchmark: benchmarkId ? {id: benchmarkId, displayValue: 'S&P 500'} : null
    });
    const response = {
      exportRows: [{id: 0, parentId: -1, name: 'Total',
        accountValues: {YTD: {BaseTotalRor: 2.5}}, benchmarkValues: {YTD: {BaseTotalRor: -1.5}}}]
    };

    it('sends no benchmark unless one is chosen, and never the account itself', () => {
      const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
      fill();
      component.onSubmit();
      expect(spy.calls.mostRecent().args[0].benchmarkId).toBe(0);
      expect(component.showBenchmark).toBeFalse();
      expect(component.displayedColumns.length).toBe(1 + component.periods.length);

      fill(100010);
      expect(component.exportForm.hasError('sameAccount')).toBeTrue();
      component.onSubmit();
      expect(spy.calls.count()).toBe(1);
    });

    it('filters securities by default, so they are not read, and sends them when the box is cleared', () => {
      const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
      fill();
      component.onSubmit();
      expect(spy.calls.mostRecent().args[0].filterSecurities).toBeTrue();
      component.exportForm.patchValue({filterSecurities: false});
      component.onSubmit();
      expect(spy.calls.mostRecent().args[0].filterSecurities).toBeFalse();
    });

    it('pairs each period\'s portfolio return with the benchmark\'s', () => {
      spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
      fill(100009);
      component.onSubmit();
      fixture.detectChanges();

      expect(component.showBenchmark).toBeTrue();
      expect(component.displayedColumns.slice(0, 3)).toEqual(['name', '1D|account-BaseTotalRor', '1D|benchmark-BaseTotalRor']);
      const ytd = ytdIndex();
      const cells = Array.from(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row td'))
        .map((td: HTMLElement) => td.textContent.trim());
      expect(cells.slice(ytd, ytd + 2)).toEqual(['2.5000', '(1.5000)']);
      expect(fixture.nativeElement.querySelectorAll('tr.group-header-row').length).toBe(1);

      const table = component.buildExport({scope: 'all', format: 'csv'} as any);
      expect(table.columns.slice(1, 3).map(c => [c.group, c.header])).toEqual([['1 Day', 'Portfolio'], ['1 Day', 'Benchmark']]);
      expect(table.details).toContain(['Benchmark', 'S&P 500']);
    });
  });

  it('shows the income or principal part of the return when chosen, in the cells and the export', () => {
    const response = {
      exportRows: [{id: 0, parentId: -1, name: 'Total',
        accountValues: {YTD: {BaseTotalRor: 2.5, CompositeIncomeTotalRor: 0.75, PrincipalTotalRor: 1.75}}, benchmarkValues: {}}]
    };
    spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
    component.exportForm.patchValue({account: {id: 100010, displayValue: 'Growth Equity'}, profile: {id: 3, displayValue: 'Gics'},
      end: new Date(2026, 10, 20)});
    component.onSubmit();
    fixture.detectChanges();
    const ytdCell = () => {
      const ytd = ytdIndex();
      return (fixture.nativeElement.querySelectorAll('tr.mat-mdc-row td')[ytd] as HTMLElement).textContent.trim();
    };
    expect(ytdCell()).toBe('2.5000');

    const select = fixture.nativeElement.querySelector('select[aria-label="Return shown"]') as HTMLSelectElement;
    select.value = 'income';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(ytdCell()).toBe('0.7500');
    let table = component.buildExport({scope: 'all', format: 'csv'} as any);
    expect(table.details).toContain(['Return', 'Income']);
    expect(table.columns[1].group).toBe('Income Return');
    expect(table.rows[0].values[ytdKey()]).toBe(0.75);

    component.onReturnTypeChange('principal');
    fixture.detectChanges();
    expect(ytdCell()).toBe('1.7500');
    table = component.buildExport({scope: 'all', format: 'csv'} as any);
    expect(table.rows[0].values[ytdKey()]).toBe(1.75);
  });

  it('shows the net of fee return on the Total row and leaves the rows below it blank', () => {
    const response = {
      exportRows: [
        {id: 0, parentId: -1, name: 'Total', accountValues: {YTD: {BaseTotalRor: 2.5, NetOfFeeTotalRor: 2.25}}, benchmarkValues: {}},
        {id: 1, parentId: 0, name: 'Equity', accountValues: {YTD: {BaseTotalRor: 3.0, NetOfFeeTotalRor: null}}, benchmarkValues: {}}]
    };
    spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
    component.exportForm.patchValue({account: {id: 100010, displayValue: 'Growth Equity'}, profile: {id: 3, displayValue: 'Gics'},
      end: new Date(2026, 10, 20)});
    component.onSubmit();
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select[aria-label="Return shown"]') as HTMLSelectElement;
    expect(Array.from(select.options).map(o => o.textContent.trim())).toContain('Net of Fee');

    component.onReturnTypeChange('netOfFee');
    fixture.detectChanges();
    const ytd = ytdIndex();
    const cell = (row: number) => ((fixture.nativeElement.querySelectorAll('tr.mat-mdc-row') as NodeListOf<HTMLElement>)[row]
      .querySelectorAll('td')[ytd] as HTMLElement).textContent.trim();
    expect(cell(0)).toBe('2.2500');
    expect(cell(1)).toBe('');
    const table = component.buildExport({scope: 'all', format: 'csv'} as any);
    expect(table.details).toContain(['Return', 'Net of Fee']);
    expect(table.columns[1].group).toBe('Net of Fee Return');
  });

  it('has the charts follow the Return picker', () => {
    const response = {
      exportRows: [{id: 0, parentId: -1, name: 'Total',
        accountValues: {YTD: {BaseTotalRor: 2.5, CompositeIncomeTotalRor: 0.75, NetOfFeeTotalRor: 2.25}}, benchmarkValues: {}}]
    };
    spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
    component.exportForm.patchValue({account: {id: 100010, displayValue: 'Growth Equity'}, profile: {id: 3, displayValue: 'Gics'},
      end: new Date(2026, 10, 20)});
    component.onSubmit();
    fixture.detectChanges();
    const charts = () => fixture.debugElement.query(By.directive(PmaReturnChartsComponent)).componentInstance as PmaReturnChartsComponent;
    expect(charts().field).toBe('BaseTotalRor');
    expect(charts().returnLabel).toBe('');

    component.onReturnTypeChange('netOfFee');
    fixture.detectChanges();
    expect(charts().field).toBe('NetOfFeeTotalRor');
    expect(charts().returnLabel).toBe('Net of Fee');
  });

  describe('columns and periods', () => {
    const response = {
      exportRows: [{id: 0, parentId: -1, name: 'Total',
        accountValues: {YTD: {BaseTotalRor: 2.5, CompositeEndMV: 1234.5}, MTD: {BaseTotalRor: 0.5, CompositeEndMV: 1200}},
        benchmarkValues: {YTD: {BaseTotalRor: -1.5}}}]
    };
    const retrieve = (benchmark: boolean) => {
      const spy = spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of(response as any));
      component.exportForm.patchValue({account: {id: 100010, displayValue: 'Growth Equity'}, profile: {id: 3, displayValue: 'Gics'},
        end: new Date(2026, 10, 20), benchmark: benchmark ? {id: 100009, displayValue: 'S&P 500'} : null});
      component.onSubmit();
      fixture.detectChanges();
      return spy;
    };
    const headers = () => [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-header-row:not(.group-header-row):not(.filter-row) th')]
      .map((th: HTMLElement) => th.textContent.trim());

    it('asks only for the chosen periods and shows them in the usual order', () => {
      component.onPeriodsChange(['YTD', 'MTD']);
      const spy = retrieve(false);
      expect(spy.calls.mostRecent().args[0].periods).toEqual(['YTD', 'MTD']);
      expect(component.shownPeriods.map(p => p.key)).toEqual(['MTD', 'YTD']);
      expect(headers()).toEqual(['Name', 'Month to Date (%)', 'Year to Date (%)']);
    });

    it('shows several columns under each period, amounts with 2 decimals, and hides the Return picker', () => {
      component.onPeriodsChange(['MTD', 'YTD']);
      component.onColumnsChange([{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'CompositeEndMV', side: 'ACCOUNT'}]);
      retrieve(false);
      expect(component.returnType).toBeNull();
      expect(fixture.nativeElement.querySelector('select[aria-label="Return shown"]')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('tr.group-header-row th.group-header').length).toBe(2);
      expect(headers()).toEqual(['Name', 'Return (%)', 'EMV', 'Return (%)', 'EMV']);
      const cells = [...fixture.nativeElement.querySelectorAll('tr.mat-mdc-row td')].map((td: HTMLElement) => td.textContent.trim());
      expect(cells.slice(3)).toEqual(['2.5000', '1,234.50']);

      const table = component.buildExport({scope: 'all', format: 'csv'} as any);
      expect(table.columns.slice(1).map(c => [c.group, c.header, c.digits])).toEqual([
        ['Month to Date', 'Return', '.4-4'], ['Month to Date', 'EMV', '.2-2'], ['Year to Date', 'Return', '.4-4'], ['Year to Date', 'EMV', '.2-2']]);
      expect(table.details.some(d => d[0] === 'Return')).toBeFalse();
    });

    it('takes over the widths saved before views', () => {
      localStorage.setItem('minerva.pmaExport.columnWidths', JSON.stringify({YTD: 150, 'bench-YTD': 90, name: 300}));
      const next = TestBed.createComponent(PMAExportComponent).componentInstance;
      expect(next.columnWidths['YTD|account-BaseTotalRor']).toBe(150);
      expect(next.columnWidths['YTD|benchmark-BaseTotalRor']).toBe(90);
      expect(next.columnWidths['name']).toBe(300);
    });

    it('opens a view with its columns and periods, and captures them for Save', () => {
      const run = spyOn(TestBed.inject(PmaExportService), 'runPmaSummaryExport').and.returnValue(of({exportRows: []} as any));
      component.onOpenView({view: {reportType: 'SUMMARY', name: 'Income', layout: {
        columns: [{field: 'CompositeIncomeTotalRor', side: 'ACCOUNT'}], periods: ['YTD']},
        criteria: {accountId: 100010, accountName: 'Growth Equity', profileId: 3, resolvedEndDate: '2026-11-30'}} as any, layoutOnly: false});
      expect(component.returnType).toBe('income');
      expect(component.layoutPeriods).toEqual(['YTD']);
      expect(component.exportForm.value.account.id).toBe(100010);
      expect(component.exportForm.value.end.getDate()).toBe(30);
      expect(run.calls.mostRecent().args[0].periods).withContext('a complete form retrieves at once').toEqual(['YTD']);

      const state = component.captureView();
      expect(state.criteria.endDate).toEqual({rule: 'FIXED', date: '2026-11-30'});
      expect(state.criteria.startDate).toBeUndefined();
      expect(state.layout.periods).toEqual(['YTD']);

      component.onOpenView({view: null, layoutOnly: false});
      expect(component.layoutPeriods.length).toBe(component.periods.length);
      expect(component.returnType).toBe('total');
    });
  });
});
