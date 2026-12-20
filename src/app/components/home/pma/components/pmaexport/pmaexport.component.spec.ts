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

describe('PMAExportComponent', () => {
  let component: PMAExportComponent;
  let fixture: ComponentFixture<PMAExportComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Not standalone: declared here with the modules PmaModule gives it
      declarations: [PMAExportComponent, PmaReturnChartsComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), provideNoopAnimations()]
    })
      .compileComponents();
  });

  beforeEach(() => {
    localStorage.removeItem('minerva.pmaExport.percentDecimals');
    fixture = TestBed.createComponent(PMAExportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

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
      expect(component.displayedColumns.slice(0, 3)).toEqual(['name', '1D', 'bench-1D']);
      const ytd = component.displayedColumns.indexOf('YTD');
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
      const ytd = component.displayedColumns.indexOf('YTD');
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
    expect(table.rows[0].values['YTD']).toBe(0.75);

    component.onReturnTypeChange('principal');
    fixture.detectChanges();
    expect(ytdCell()).toBe('1.7500');
    table = component.buildExport({scope: 'all', format: 'csv'} as any);
    expect(table.rows[0].values['YTD']).toBe(1.75);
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
    const ytd = component.displayedColumns.indexOf('YTD');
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
});
