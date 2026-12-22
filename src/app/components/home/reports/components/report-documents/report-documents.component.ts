/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, DestroyRef, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {PERIOD_LABELS, REPORT_TYPE_LABELS} from '../../../pma/data/report-views/report-view';
import {DocumentFormat, fileSize, FORMAT_LABELS, ReportDocument} from '../../data/report-document';
import {ReportDocumentService} from '../../services/report-document.service';

export const DOCUMENTS_PAGE_SIZE = 50;

/**
 * Reports > Documents: every PDF and Excel file made from a saved report, newest first, searched by report or file name,
 * format and "Made by me". Each downloads again exactly as it was made.
 */
@Component({
  selector: 'app-report-documents',
  templateUrl: './report-documents.component.html',
  styleUrls: ['./report-documents.component.css'],
  standalone: false
})
export class ReportDocumentsComponent implements OnInit {

  readonly size = DOCUMENTS_PAGE_SIZE;
  readonly formatLabels = FORMAT_LABELS;
  readonly typeLabels: Record<string, string> = {...REPORT_TYPE_LABELS, TEMPLATE: 'Template'};
  readonly formats: DocumentFormat[] = ['PDF', 'XLSX'];

  documents: ReportDocument[] = [];
  total = 0;
  page = 0;
  loading = false;
  loaded = false;
  error = '';
  text = '';
  format: DocumentFormat | '' = '';
  mine = false;
  downloading: number | null = null;

  private readonly search$ = new Subject<void>();

  constructor(private service: ReportDocumentService, private destroyRef: DestroyRef) {
  }

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page = 0;
      this.reload();
    });
    this.reload();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.size));
  }

  get countNote(): string {
    if (!this.loaded) {
      return '';
    }
    return this.total === 1 ? '1 document' : `${this.total} documents`;
  }

  get emptyNote(): string {
    return this.text.trim() || this.format || this.mine ? 'No document matches.'
      : 'No documents yet. Make one with PDF or Excel beside a report’s Run.';
  }

  onSearch(): void {
    this.search$.next();
  }

  onFilterChange(): void {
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
    this.service.find({mine: this.mine, format: this.format, text: this.text}, this.page, this.size)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.documents = page.content ?? [];
          this.total = page.totalElements ?? this.documents.length;
          this.loaded = true;
        },
        error: e => this.error = apiErrorMessage(e)
      });
  }

  download(document: ReportDocument): void {
    this.error = '';
    this.downloading = document.documentId;
    this.service.download(document).pipe(finalize(() => this.downloading = null)).subscribe({
      error: e => this.error = apiErrorMessage(e)
    });
  }

  accountText(d: ReportDocument): string {
    return d.accountName ?? d.accountCode ?? `Account ${d.accountId}`;
  }

  benchmarkText(d: ReportDocument): string {
    return d.benchmarkId == null ? '' : d.benchmarkName ?? d.benchmarkCode ?? `Account ${d.benchmarkId}`;
  }

  datesText(d: ReportDocument): string {
    return d.startDate ? `${d.startDate} to ${d.endDate}` : `As of ${d.endDate}`;
  }

  periodText(d: ReportDocument): string {
    return d.period ? PERIOD_LABELS[d.period] ?? d.period : '';
  }

  sizeText(d: ReportDocument): string {
    return fileSize(d.sizeBytes);
  }

  trackDocument(_: number, d: ReportDocument): number {
    return d.documentId;
  }
}
