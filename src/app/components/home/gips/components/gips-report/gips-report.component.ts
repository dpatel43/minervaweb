/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ElementRef, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges, ViewChild} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, UntypedFormControl, UntypedFormGroup} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AlertService} from '../../../../../services/alert.service';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {localDate} from '../../../accountmgmt/data/dates';
import {printDocument} from '../../../../common/print-document/print-document';
import {buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRow, TableExport} from '../../../../common/table-export/table-export';
import {today} from '../../../common/form-validation/form-validation';
import {CompositeReport, ReportPeriod} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {REPORT_PRINT_CSS} from './report-style';

const DEFAULT_YEARS = 10;

const inOrder = (form: AbstractControl) => form.value.from > form.value.to ? {order: true} : null;

/**
 * A composite's GIPS report as it is now: whole years that are over, with its disclosures, to print (or save as PDF) and
 * for Excel. While something GIPS requires is missing it says so and is marked as a draft, also on paper.
 */
@Component({
  selector: 'app-gips-report',
  templateUrl: './gips-report.component.html',
  styleUrls: ['./gips-report.component.css'],
  standalone: false
})
export class GipsReportComponent implements OnChanges, OnDestroy {
  @Input({required: true}) composite!: CompositeSettings;
  /** Its tab is showing. It loads each time, since a note or the firm may have changed on another tab */
  @Input() active = false;

  @ViewChild('paper') paper?: ElementRef<HTMLElement>;

  readonly form = new UntypedFormGroup({from: new UntypedFormControl(0), to: new UntypedFormControl(0)}, {validators: inOrder});

  /** From the composite's inception, the latest first */
  years: number[] = [];
  report: CompositeReport | null = null;
  blocking: string[] = [];
  warnings: string[] = [];
  /** With one its name is the column's, with more it is beside each return */
  benchmarks: string[] = [];
  loading = false;
  exporting = false;

  private compositeId = 0;
  private request?: Subscription;
  private readonly changes: Subscription;

  constructor(private gipsService: GipsService, private alerts: AlertService, @Inject(LOCALE_ID) private locale: string) {
    this.changes = this.form.valueChanges.subscribe(() => this.load());
  }

  ngOnChanges(changes: SimpleChanges): void {
    const account = this.composite.account!;
    if (changes['composite']) {
      this.setYears(account.accountId, account.inceptionDate);
    }
    if (this.active) {
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.changes.unsubscribe();
  }

  load(): void {
    this.request?.unsubscribe();
    if (this.form.invalid) {
      this.show(null);
      return;
    }
    const {from, to} = this.form.value;
    this.loading = true;
    this.request = this.gipsService.findReport(this.compositeId, `${from}-01-01`, `${to}-12-31`)
      .pipe(finalize(() => this.loading = false))
      // the page alert shows the API's message; a report of other years mustn't stay
      .subscribe({next: report => this.show(report), error: () => this.show(null)});
  }

  /** A year by itself, or the dates of a part of one */
  periodText(p: ReportPeriod): string {
    return p.startDate === `${p.year}-01-01` && p.endDate === `${p.year}-12-31` ? String(p.year) : `${this.day(p.startDate)} – ${this.day(p.endDate)}`;
  }

  breakText(p: ReportPeriod): string {
    const last = localDate(p.startDate);
    last.setDate(last.getDate() - 1);
    return `Break: no accounts from ${this.day(p.breakStartDate!)} to ${formatDate(last, 'MM/dd/yyyy', this.locale)}. Returns before and after are not linked.`;
  }

  print(): void {
    if (this.report && this.paper) {
      printDocument(this.paper.nativeElement.outerHTML, this.fileParts().join(' - '), REPORT_PRINT_CSS);
    }
  }

  async excel(): Promise<void> {
    if (!this.report || this.exporting) {
      return;
    }
    this.exporting = true;
    const name = exportFileName(this.fileParts(), 'xlsx');
    try {
      downloadBlob(await buildExportFile(this.toTable(this.report), 'xlsx'), name);
    } catch {
      this.alerts.error('The Excel file couldn\'t be made. Try again.');
    } finally {
      this.exporting = false;
    }
  }

  /** The report as a sheet: returns in percent as raw numbers, with the disclosures under them */
  toTable(report: CompositeReport): TableExport {
    const percent = (key: string, header: string): ExportColumn => ({key, header, digits: '1.2-2', percent: true, widthPx: 110});
    const compared = this.benchmarks.length > 0;
    const columns: ExportColumn[] = [
      {key: 'period', header: 'Period', widthPx: 180},
      percent('gross', 'Gross-of-fees return'), percent('net', 'Net-of-fees return'),
      ...(compared ? [percent('benchmark', (this.benchmarks.length === 1 ? this.benchmarks[0] : 'Benchmark') + ' return')] : []),
      percent('deviation', 'Composite 3-year std. dev.'),
      ...(compared ? [percent('benchmarkDeviation', 'Benchmark 3-year std. dev.')] : []),
      percent('dispersion', 'Internal dispersion'),
      {key: 'accounts', header: 'Number of accounts', digits: '1.0-0', widthPx: 110},
      {key: 'compositeAssets', header: 'Composite assets', digits: '1.0-0', widthPx: 130},
      {key: 'firmAssets', header: 'Firm assets', digits: '1.0-0', widthPx: 130},
      ...(this.benchmarks.length > 1 ? [{key: 'benchmarkName', header: 'Benchmark', widthPx: 160}] : [])
    ];
    const part = (value: number | null) => value == null ? 'n/a' : value * 100;
    const rows: ExportRow[] = [];
    for (const p of report.periods) {
      if (p.breakStartDate) {
        rows.push({level: 0, context: true, values: {period: this.breakText(p)}});
      }
      rows.push({
        level: 0, values: {
          period: this.periodText(p), gross: part(p.grossReturn), net: part(p.netReturn), benchmarkName: p.benchmarkName, benchmark: part(p.benchmarkReturn),
          deviation: part(p.standardDeviation3Y), benchmarkDeviation: part(p.benchmarkStandardDeviation3Y), dispersion: part(p.dispersion),
          accounts: p.fiveOrFewerAccounts ? '5 or fewer' : p.accounts ?? 'n/a', compositeAssets: p.compositeAssets ?? 'n/a', firmAssets: p.firmAssets ?? 'n/a'
        }
      });
    }
    return {
      title: 'GIPS Composite Report',
      details: [
        ...(report.draft ? [['Status', 'DRAFT: not for distribution'] as [string, string]] : []),
        ['Composite', report.account.name], ['Firm', report.firmName ?? ''], ['As of', this.day(report.endDate)], ['Currency', report.account.currencyName ?? '']
      ],
      columns, rows, notes: report.disclosures.map(d => [d.title, d.text])
    };
  }

  private show(report: CompositeReport | null): void {
    this.report = report;
    this.blocking = (report?.checks ?? []).filter(c => c.blocking).map(c => c.message);
    this.warnings = (report?.checks ?? []).filter(c => !c.blocking).map(c => c.message);
    this.benchmarks = [...new Set((report?.periods ?? []).map(p => p.benchmarkName).filter((name): name is string => !!name))];
  }

  /** Keeps the years picked when the same composite was only loaded again, for example after a job */
  private setYears(compositeId: number, inceptionDate: string | null): void {
    const last = today().getFullYear() - 1;
    const first = Math.min(last, inceptionDate ? localDate(inceptionDate).getFullYear() : last - DEFAULT_YEARS + 1);
    this.years = Array.from({length: last - first + 1}, (_, i) => last - i);
    const {from, to} = this.form.value;
    if (compositeId !== this.compositeId || !this.years.includes(from) || !this.years.includes(to)) {
      this.compositeId = compositeId;
      this.show(null);
      this.form.setValue({from: Math.max(first, last - DEFAULT_YEARS + 1), to: last}, {emitEvent: false});
    }
  }

  private fileParts(): string[] {
    return ['GIPS Composite Report', this.report!.account.name, this.report!.endDate, ...(this.report!.draft ? ['DRAFT'] : [])];
  }

  private day(date: string): string {
    return formatDate(localDate(date), 'MM/dd/yyyy', this.locale);
  }
}
