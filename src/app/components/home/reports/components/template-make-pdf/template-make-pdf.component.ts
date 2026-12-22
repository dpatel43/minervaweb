/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, EventEmitter, Input, OnChanges, Output} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {isoDay, localDate, pickerValue} from '../../../pma/data/report-views/report-view';
import {ReportDocument} from '../../data/report-document';
import {ReportTemplate} from '../../data/report-template';
import {ReportTemplateService} from '../../services/report-template.service';

type Picked = { id: number; displayValue: string } | null;

const picked = (value: unknown): Picked =>
  value && typeof value === 'object' && 'id' in (value as object) ? value as Picked : null;

/**
 * Make PDF of a saved template: the account, benchmark and dates (filled from the template, the account required), then
 * the server makes the pack, keeps it under Documents, and it is downloaded. Emits the document made, or null on Cancel.
 */
@Component({
  selector: 'app-template-make-pdf',
  templateUrl: './template-make-pdf.component.html',
  styleUrls: ['./template-make-pdf.component.css'],
  standalone: false
})
export class TemplateMakePdfComponent implements OnChanges {
  @Input({required: true}) template!: ReportTemplate;
  /** Distinct per place used, for the inputs' ids */
  @Input() idPrefix = 'tm';
  @Output() closed = new EventEmitter<ReportDocument | null>();

  account: Picked = null;
  benchmark: Picked = null;
  startDate = '';
  endDate = '';
  error = '';
  making = false;

  constructor(private templates: ReportTemplateService) {
  }

  ngOnChanges(): void {
    const c = this.template.criteria ?? {};
    this.account = pickerValue(c.accountId, c.accountName);
    this.benchmark = pickerValue(c.benchmarkId, c.benchmarkName);
    this.startDate = c.resolvedStartDate ?? '';
    this.endDate = c.resolvedEndDate ?? '';
    this.error = '';
  }

  get today(): string {
    return isoDay(new Date())!;
  }

  make(): void {
    if (this.making) {
      return;
    }
    const account = picked(this.account);
    const benchmark = picked(this.benchmark);
    this.error = !account ? 'Choose the account to make the PDF for.'
      : benchmark && benchmark.id === account.id ? 'The benchmark must be another account.'
        : !this.endDate ? 'Choose the end date.'
          : this.startDate && localDate(this.startDate) > localDate(this.endDate) ? 'The start date comes after the end date.' : '';
    if (this.error) {
      return;
    }
    this.making = true;
    this.templates.makeAndDownload(this.template.templateId!, {
      accountId: account!.id, benchmarkId: benchmark?.id, startDate: this.startDate || undefined, endDate: this.endDate
    }).pipe(finalize(() => this.making = false)).subscribe({
      next: document => this.closed.emit(document),
      error: e => this.error = apiErrorMessage(e)
    });
  }
}
