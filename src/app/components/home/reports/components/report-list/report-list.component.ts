/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, DestroyRef, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportDocumentService} from '../../services/report-document.service';
import {DocumentFormat, FORMAT_LABELS} from '../../data/report-document';
import {
  describeDates,
  isoDay,
  localDate,
  PERIOD_LABELS,
  REPORT_TYPE_LABELS,
  ReportDefinition,
  ReportScope,
  ReportType
} from '../../../pma/data/report-views/report-view';

export const PAGE_SIZE = 50;

/** Open the report in its screen, or make it into a PDF or Excel document */
export type RunAction = 'open' | DocumentFormat;

/**
 * What Run, PDF and Excel ask for first: the parts the report leaves to run time, or all for Run for…; action is the
 * one the user started with, and the dialog offers the others too
 */
export interface RunDialog {
  report: ReportDefinition;
  action: RunAction;
  account: { id: number; displayValue: string } | null;
  benchmark: { id: number; displayValue: string } | null;
  startDate: string;
  endDate: string;
  askStart: boolean;
  askEnd: boolean;
  error: string;
}

/**
 * One section of the Reports screen: a page of reports (the user's own, shared with them, or every shared one), searched
 * by name and type. Run opens a report in its screen, asking first for what it leaves to run time (the account, an
 * attribution's benchmark, dates); Run for… asks for another account. Edit and Delete for reports the user may change.
 */
@Component({
  selector: 'app-report-list',
  templateUrl: './report-list.component.html',
  styleUrls: ['./report-list.component.css'],
  standalone: false
})
export class ReportListComponent implements OnInit {

  @Input({required: true}) scope!: ReportScope;
  @Output() edit = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();

  readonly typeLabels = REPORT_TYPE_LABELS;
  readonly types: ReportType[] = ['SUMMARY', 'HISTORY', 'ATTRIBUTION'];
  readonly size = PAGE_SIZE;

  reports: ReportDefinition[] = [];
  total = 0;
  page = 0;
  loading = false;
  loaded = false;
  error = '';
  note = '';
  text = '';
  reportType: ReportType | '' = '';
  deleting: ReportDefinition | null = null;
  run: RunDialog | null = null;
  /** The document being made, by report id and format */
  making: { reportId: number; format: DocumentFormat } | null = null;
  readonly formatLabels = FORMAT_LABELS;

  private readonly search$ = new Subject<void>();

  constructor(private views: ReportViewService, private links: ReportLinkService, private documents: ReportDocumentService,
              private destroyRef: DestroyRef) {
  }

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page = 0;
      this.reload();
    });
    this.reload();
  }

  get showOwner(): boolean {
    return this.scope !== 'mine';
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.size));
  }

  get countNote(): string {
    if (!this.loaded) {
      return '';
    }
    return this.total === 1 ? '1 report' : `${this.total} reports`;
  }

  get emptyNote(): string {
    if (this.text.trim() || this.reportType) {
      return 'No report matches.';
    }
    return this.scope === 'mine' ? 'You have no saved reports yet. Start one with New report, or save a view on a report screen.'
      : this.scope === 'shared' ? 'Nobody has shared a report with you yet.' : 'No report is shared.';
  }

  onSearch(): void {
    this.search$.next();
  }

  onTypeChange(): void {
    this.page = 0;
    this.reload();
  }

  goTo(page: number): void {
    if (page >= 0 && page < this.pageCount && page !== this.page) {
      this.page = page;
      this.reload();
    }
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.views.findReports(this.scope, {reportType: this.reportType, text: this.text}, this.page, this.size)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.reports = page.content ?? [];
          this.total = page.totalElements ?? this.reports.length;
          this.loaded = true;
          // The last page emptied by a delete: show the one before
          if (!this.reports.length && this.page > 0) {
            this.goTo(this.page - 1);
          }
        },
        error: e => this.error = apiErrorMessage(e)
      });
  }

  accountText(report: ReportDefinition): string {
    const c = report.criteria ?? {};
    return c.accountId == null ? 'Chosen at run time' : c.accountName ?? `Account ${c.accountId}`;
  }

  benchmarkText(report: ReportDefinition): string {
    const c = report.criteria ?? {};
    if (c.benchmarkId != null) {
      return c.benchmarkName ?? `Account ${c.benchmarkId}`;
    }
    return report.reportType === 'ATTRIBUTION' ? 'Chosen at run time' : '';
  }

  datesText(report: ReportDefinition): string {
    return describeDates(report);
  }

  periodText(report: ReportDefinition): string {
    if (report.reportType === 'SUMMARY') {
      return report.layout?.periods?.length ? report.layout.periods.join(', ') : 'Every period';
    }
    return PERIOD_LABELS[report.criteria?.period ?? (report.reportType === 'ATTRIBUTION' ? 'C' : 'M')] ?? '';
  }

  sharingText(report: ReportDefinition): string {
    if (report.visibility === 'ALL') {
      return 'Everyone';
    }
    if (report.visibility === 'GROUP') {
      return report.aclGroupName ? `Group ${report.aclGroupName}` : 'A group';
    }
    return report.mine ? 'Only me' : 'Private';
  }

  canEdit(report: ReportDefinition): boolean {
    return !!report.mine || !!report.editable;
  }

  /** Opens the report in its screen, asking first for what it leaves to run time */
  onRun(report: ReportDefinition): void {
    this.start(report, 'open');
  }

  /** Makes the report into a PDF or Excel document and downloads it, asking first for what it leaves to run time */
  onDocument(report: ReportDefinition, format: DocumentFormat): void {
    this.start(report, format);
  }

  private start(report: ReportDefinition, action: RunAction): void {
    const dialog = this.newRunDialog(report, false, action);
    if (dialog.account && (dialog.benchmark || report.reportType !== 'ATTRIBUTION') && !dialog.askStart && !dialog.askEnd) {
      if (action === 'open') {
        this.links.open(report);
      } else {
        this.makeDocument(report, action, {});
      }
      return;
    }
    this.run = dialog;
  }

  /** Runs the report for an account (and benchmark, dates) chosen now */
  onRunFor(report: ReportDefinition): void {
    this.run = this.newRunDialog(report, true, 'open');
  }

  private newRunDialog(report: ReportDefinition, askAll: boolean, action: RunAction): RunDialog {
    const c = report.criteria ?? {};
    const pick = (id?: number, name?: string) => id == null ? null : {id, displayValue: name ?? String(id)};
    return {
      report,
      action,
      account: askAll ? null : pick(c.accountId, c.accountName),
      benchmark: pick(c.benchmarkId, c.benchmarkName),
      startDate: c.resolvedStartDate ?? '',
      endDate: c.resolvedEndDate ?? '',
      askStart: report.reportType !== 'SUMMARY' && !c.resolvedStartDate,
      askEnd: !c.resolvedEndDate,
      error: ''
    };
  }

  get runNeedsBenchmark(): boolean {
    return this.run?.report.reportType === 'ATTRIBUTION';
  }

  /** The dialog's Run, PDF or Excel */
  confirmRun(action: RunAction = this.run?.action ?? 'open'): void {
    const d = this.run;
    if (!d) {
      return;
    }
    d.action = action;
    const account = d.account && typeof d.account === 'object' ? d.account : null;
    const benchmark = d.benchmark && typeof d.benchmark === 'object' ? d.benchmark : null;
    if (!account) {
      d.error = 'Choose the account to run the report for.';
      return;
    }
    if (this.runNeedsBenchmark && !benchmark) {
      d.error = 'Choose the benchmark: an attribution report measures the account against one.';
      return;
    }
    if (benchmark && benchmark.id === account.id) {
      d.error = 'The benchmark must be another account.';
      return;
    }
    if ((d.report.reportType !== 'SUMMARY' && !d.startDate) || !d.endDate) {
      d.error = 'Choose the dates to run the report for.';
      return;
    }
    if (d.report.reportType !== 'SUMMARY' && localDate(d.startDate) > localDate(d.endDate)) {
      d.error = 'The start date comes after the end date.';
      return;
    }
    this.run = null;
    if (action !== 'open') {
      this.makeDocument(d.report, action, {
        accountId: account.id,
        benchmarkId: benchmark?.id,
        startDate: d.report.reportType === 'SUMMARY' ? undefined : d.startDate,
        endDate: d.endDate
      });
      return;
    }
    const criteria = {
      ...d.report.criteria,
      accountId: account.id, accountName: account.displayValue,
      benchmarkId: benchmark?.id, benchmarkName: benchmark?.displayValue,
      resolvedStartDate: d.report.reportType === 'SUMMARY' ? undefined : d.startDate,
      resolvedEndDate: d.endDate
    };
    this.links.open({...d.report, criteria});
  }

  /** Makes the document on the server (which keeps it under Documents) and downloads it */
  private makeDocument(report: ReportDefinition, format: DocumentFormat,
                       overrides: { accountId?: number; benchmarkId?: number; startDate?: string; endDate?: string }): void {
    if (this.making) {
      return;
    }
    this.note = '';
    this.error = '';
    this.making = {reportId: report.reportId!, format};
    this.documents.createAndDownload(report.reportId!, {format, ...overrides})
      .pipe(finalize(() => this.making = null))
      .subscribe({
        next: document => this.note = `Made ${document.fileName}. Documents lists it too.`,
        error: e => this.error = apiErrorMessage(e)
      });
  }

  isMaking(report: ReportDefinition, format: DocumentFormat): boolean {
    return this.making?.reportId === report.reportId && this.making?.format === format;
  }

  get today(): string {
    return isoDay(new Date())!;
  }

  onEdit(report: ReportDefinition): void {
    this.edit.emit(report.reportId!);
  }

  onCopy(report: ReportDefinition): void {
    this.note = '';
    this.error = '';
    this.views.copy(report).subscribe({
      next: copy => {
        this.note = this.scope === 'mine' ? `Copied as ${copy.name}.` : `Copied to My reports as ${copy.name}.`;
        if (this.scope === 'mine') {
          this.reload();
        }
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  confirmDelete(): void {
    const report = this.deleting;
    if (!report) {
      return;
    }
    this.views.delete(report).subscribe({
      next: () => {
        this.deleting = null;
        this.note = `Deleted ${report.name}.`;
        this.reload();
      },
      error: e => {
        this.deleting = null;
        this.error = apiErrorMessage(e);
      }
    });
  }

  trackReport(_: number, report: ReportDefinition): number | undefined {
    return report.reportId;
  }
}
