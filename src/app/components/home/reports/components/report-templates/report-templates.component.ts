/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, DestroyRef, EventEmitter, OnInit, Output} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {describeDates} from '../../../pma/data/report-views/report-view';
import {ReportDocument} from '../../data/report-document';
import {ReportTemplate, sectionKindsText, TemplateScope} from '../../data/report-template';
import {ReportTemplateService} from '../../services/report-template.service';

export const TEMPLATE_PAGE_SIZE = 50;

/**
 * Reports > Templates: the document templates the user may open (their own and those shared with them, or for a user
 * who may edit shared reports every shared one), server-paged and searched by name. Make PDF asks for the account and
 * dates (filled from the template) and downloads the pack; Edit, Copy and Delete as for saved reports.
 */
@Component({
  selector: 'app-report-templates',
  templateUrl: './report-templates.component.html',
  styleUrls: ['../report-list/report-list.component.css', './report-templates.component.css'],
  standalone: false
})
export class ReportTemplatesComponent implements OnInit {

  @Output() edit = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();
  /** Set by the workspace once a pack was made, so Documents reloads */
  @Output() made = new EventEmitter<void>();

  readonly size = TEMPLATE_PAGE_SIZE;
  readonly kindsText = sectionKindsText;
  scope: TemplateScope = 'any';
  canSeeAllShared = false;
  templates: ReportTemplate[] = [];
  total = 0;
  page = 0;
  loading = false;
  loaded = false;
  error = '';
  note = '';
  text = '';
  deleting: ReportTemplate | null = null;
  /** The template whose PDF is being asked for */
  make: ReportTemplate | null = null;

  private readonly search$ = new Subject<void>();

  constructor(private templateService: ReportTemplateService, private access: AccessService, private destroyRef: DestroyRef) {
  }

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page = 0;
      this.reload();
    });
    this.access.can$(Actions.EDIT_SHARED_REPORTS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(can => this.canSeeAllShared = can);
    this.reload();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.size));
  }

  get countNote(): string {
    return !this.loaded ? '' : this.total === 1 ? '1 template' : `${this.total} templates`;
  }

  get emptyNote(): string {
    if (this.text.trim() || this.scope !== 'any') {
      return 'No template matches.';
    }
    return 'No templates yet. A template puts a cover, key figures, charts, report tables and your own text into one PDF:'
      + ' start one with New template.';
  }

  onSearch(): void {
    this.search$.next();
  }

  onScopeChange(scope: TemplateScope): void {
    this.scope = scope;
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
    this.templateService.find(this.scope, this.text, this.page, this.size)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.templates = page.content ?? [];
          this.total = page.totalElements ?? this.templates.length;
          this.loaded = true;
          if (!this.templates.length && this.page > 0) {
            this.goTo(this.page - 1);
          }
        },
        error: e => this.error = apiErrorMessage(e)
      });
  }

  accountText(t: ReportTemplate): string {
    const c = t.criteria ?? {};
    return c.accountId == null ? 'Chosen when made' : c.accountName ?? `Account ${c.accountId}`;
  }

  datesText(t: ReportTemplate): string {
    return describeDates({reportType: 'HISTORY', criteria: {startDate: t.criteria?.startDate, endDate: t.criteria?.endDate}})
      .replace(/chosen at run time/gi, m => m[0] === 'C' ? 'Chosen when made' : 'chosen when made');
  }

  sharingText(t: ReportTemplate): string {
    if (t.visibility === 'ALL') {
      return 'Everyone';
    }
    if (t.visibility === 'GROUP') {
      return t.aclGroupName ? `Group ${t.aclGroupName}` : 'A group';
    }
    return t.mine ? 'Only me' : 'Private';
  }

  canEdit(t: ReportTemplate): boolean {
    return !!t.mine || !!t.editable;
  }

  /** Make PDF: always asks, with the template's account and dates filled in */
  onMake(t: ReportTemplate): void {
    this.note = '';
    this.make = t;
  }

  onMade(document: ReportDocument | null): void {
    this.make = null;
    if (document) {
      this.note = `Made ${document.fileName}. Documents lists it too.`;
      this.made.emit();
    }
  }

  onCopy(t: ReportTemplate): void {
    this.note = '';
    this.error = '';
    this.templateService.copy(t).subscribe({
      next: copy => {
        this.note = `Copied as ${copy.name}.`;
        this.reload();
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  confirmDelete(): void {
    const t = this.deleting;
    if (!t) {
      return;
    }
    this.templateService.delete(t).subscribe({
      next: () => {
        this.deleting = null;
        this.note = `Deleted ${t.name}.`;
        this.reload();
      },
      error: e => {
        this.deleting = null;
        this.error = apiErrorMessage(e);
      }
    });
  }

  trackTemplate(_: number, t: ReportTemplate): number | undefined {
    return t.templateId;
  }
}
