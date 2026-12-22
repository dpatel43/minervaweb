/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ReportDocumentService} from '../../services/report-document.service';
import {DocumentFormat, FORMAT_LABELS} from '../../data/report-document';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {defaultColumns} from '../../../pma/data/report-views/default-columns';
import {
  columnId,
  columnLabel,
  DateRule,
  END_RULES,
  fieldLabel,
  PERIOD_LABELS,
  REPORT_TYPE_LABELS,
  ReportColumn,
  ReportDefinition,
  ReportField,
  ReportRun,
  ReportType,
  SIDE_LABELS,
  START_RULES,
  SUMMARY_PERIODS,
  Visibility
} from '../../../pma/data/report-views/report-view';

type Picked = { id: number; displayValue: string } | null;

/** The builder's form: the report as edited */
export interface BuilderModel {
  name: string;
  description: string;
  reportType: ReportType;
  visibility: Visibility;
  aclGroup: Picked;
  /** Chosen when the report is run, not stored */
  accountAtRunTime: boolean;
  account: Picked;
  benchmark: Picked;
  profile: Picked;
  period: string;
  startRule: string;
  startDate: string;
  startCount: number;
  endRule: string;
  endDate: string;
  filterSecurities: boolean;
  filterCategories: boolean;
  columns: ReportColumn[];
  periods: string[];
  percentDecimals: number;
  sortColumn: string;
  sortDirection: 'asc' | 'desc';
}

/** No date rule: the date is chosen when the report is run */
export const RUN_TIME = '';

const picked = (value: unknown): { id: number; displayValue: string } | null =>
  value && typeof value === 'object' && 'id' in (value as object) ? value as { id: number; displayValue: string } : null;

/**
 * The report builder: a new report, or one of the user's own (or a shared one with EDIT_SHARED_REPORTS), as one page of
 * sections: basics and sharing, data (profile, account and benchmark, either fixed or chosen at run time), dates (rules
 * worked out on each run), columns, rows and display, and a preview that runs the report as edited, unsaved, for an
 * account. Save keeps the builder open; Run opens the saved report in its screen.
 */
@Component({
  selector: 'app-report-builder',
  templateUrl: './report-builder.component.html',
  styleUrls: ['./report-builder.component.css'],
  standalone: false
})
export class ReportBuilderComponent implements OnInit {

  /** null: a new report */
  @Input() reportId: number | null = null;
  /** true when something was saved or deleted, so the lists reload */
  @Output() closed = new EventEmitter<boolean>();

  readonly typeLabels = REPORT_TYPE_LABELS;
  readonly types: ReportType[] = ['SUMMARY', 'HISTORY', 'ATTRIBUTION'];
  readonly endRules = [{rule: RUN_TIME, label: 'Chosen at run time'}, ...END_RULES];
  readonly startRules = [{rule: RUN_TIME, label: 'Chosen at run time'}, ...START_RULES];
  readonly periodOptions = Object.entries(PERIOD_LABELS).map(([key, label]) => ({key, label}));
  readonly summaryPeriods = SUMMARY_PERIODS;
  readonly sideLabels = SIDE_LABELS;
  readonly decimals = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  model: BuilderModel = this.newModel('HISTORY');
  /** The saved report as read or last saved; null while new */
  saved: ReportDefinition | null = null;
  loading = false;
  saving = false;
  savedNote = '';
  error = '';
  /** Changed since loaded or saved */
  dirty = false;
  /** Saved at least once, so the lists reload on Back */
  private savedAnything = false;
  /** The profile's fields, to tell percentages from amounts */
  fields: ReportField[] = [];

  previewAccount: Picked = null;
  previewBenchmark: Picked = null;
  previewing = false;
  previewError = '';
  preview: ReportRun | null = null;

  /** The document being made from the saved report */
  making: DocumentFormat | null = null;
  readonly formatLabels = FORMAT_LABELS;

  constructor(private views: ReportViewService, private links: ReportLinkService, private documents: ReportDocumentService) {
  }

  ngOnInit(): void {
    if (this.reportId == null) {
      this.loadFields();
      return;
    }
    this.loading = true;
    this.views.findView(this.reportId).pipe(finalize(() => this.loading = false)).subscribe({
      next: view => {
        this.saved = view;
        this.model = this.toModel(view);
        this.dirty = false;
        this.loadFields();
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  get isNew(): boolean {
    return this.saved?.reportId == null;
  }

  get hasStartDate(): boolean {
    return this.model.reportType !== 'SUMMARY';
  }

  get title(): string {
    return this.isNew ? 'New report' : this.saved!.name;
  }

  get ownerNote(): string {
    return this.saved && !this.saved.mine ? `${this.saved.ownerName}’s report: your changes keep them as its owner.` : '';
  }

  get profileId(): number | null {
    return picked(this.model.profile)?.id ?? null;
  }

  get defaults(): ReportColumn[] {
    return defaultColumns(this.model.reportType);
  }

  /** Sort choices: each column (Summary: in each period) */
  get sortOptions(): { id: string; label: string }[] {
    const columns = this.model.columns.map(c => ({id: columnId(c), label: `${this.sideLabels[c.side]} ${columnLabel(c)}`}));
    if (this.model.reportType !== 'SUMMARY') {
      return columns;
    }
    const periods = this.model.periods.length ? this.model.periods : this.summaryPeriods.map(p => p.key);
    return ([] as { id: string; label: string }[]).concat(...periods.map(p => columns.map(c => ({id: `${p}|${c.id}`, label: `${p} ${c.label}`}))));
  }

  isPercent(field: string): boolean {
    return this.fields.find(f => f.name === field)?.percent ?? false;
  }

  fieldName(column: ReportColumn): string {
    return fieldLabel(column.field);
  }

  changed(): void {
    this.dirty = true;
    this.savedNote = '';
  }

  onTypeChange(type: ReportType): void {
    if (!this.isNew || type === this.model.reportType) {
      return;
    }
    // A report type's columns and options differ: start from its Default view, keeping the basics and the data
    const next = this.newModel(type);
    const keep = this.model;
    this.model = {
      ...next, name: keep.name, description: keep.description, visibility: keep.visibility, aclGroup: keep.aclGroup,
      accountAtRunTime: keep.accountAtRunTime, account: keep.account, benchmark: keep.benchmark, profile: keep.profile
    };
    this.preview = null;
    this.changed();
    this.loadFields();
  }

  onProfileChange(profile: Picked): void {
    const before = this.profileId;
    this.model.profile = profile;
    this.changed();
    if (this.profileId !== before) {
      this.preview = null;
      this.loadFields();
    }
  }

  onColumnsChange(columns: ReportColumn[]): void {
    // The chooser knows nothing of labels and groups: keep the ones set here
    const before = new Map(this.model.columns.map(c => [columnId(c), c]));
    this.model.columns = columns.map(c => ({...c, label: before.get(columnId(c))?.label ?? c.label, group: before.get(columnId(c))?.group ?? c.group}));
    if (this.model.sortColumn && !this.sortOptions.some(o => o.id === this.model.sortColumn)) {
      this.model.sortColumn = '';
    }
    this.changed();
  }

  moveColumn(index: number, by: -1 | 1): void {
    const to = index + by;
    if (to < 0 || to >= this.model.columns.length) {
      return;
    }
    const columns = [...this.model.columns];
    [columns[index], columns[to]] = [columns[to], columns[index]];
    this.model.columns = columns;
    this.changed();
  }

  removeColumn(index: number): void {
    this.model.columns = this.model.columns.filter((_, i) => i !== index);
    this.changed();
  }

  togglePeriod(key: string): void {
    const set = new Set(this.model.periods);
    set.has(key) ? set.delete(key) : set.add(key);
    this.model.periods = this.summaryPeriods.map(p => p.key).filter(k => set.has(k));
    this.changed();
  }

  ruleHasCount(rule: string): boolean {
    return rule === 'MONTHS_BACK' || rule === 'YEARS_BACK';
  }

  /** The report as the API takes it */
  toDefinition(): ReportDefinition {
    const m = this.model;
    const rule = (r: string, date: string, count: number): DateRule | undefined =>
      r === RUN_TIME ? undefined : r === 'FIXED' ? {rule: r, date} : this.ruleHasCount(r) ? {rule: r, count} : {rule: r};
    const summary = m.reportType === 'SUMMARY';
    return {
      reportId: this.saved?.reportId,
      version: this.saved?.version,
      name: m.name.trim(),
      description: m.description.trim() || undefined,
      reportType: m.reportType,
      visibility: m.visibility,
      aclGroupId: m.visibility === 'GROUP' ? picked(m.aclGroup)?.id : undefined,
      criteria: {
        accountId: m.accountAtRunTime ? undefined : picked(m.account)?.id,
        benchmarkId: picked(m.benchmark)?.id,
        profileId: this.profileId ?? undefined,
        period: summary ? undefined : m.period || undefined,
        filterSecurities: m.filterSecurities,
        filterCategories: m.filterCategories,
        startDate: summary ? undefined : rule(m.startRule, m.startDate, m.startCount),
        endDate: rule(m.endRule, m.endDate, 0)
      },
      layout: {
        ...(this.saved?.layout ?? {}),
        columns: m.columns.map(c => ({field: c.field, side: c.side, label: c.label?.trim() || undefined, group: c.group?.trim() || undefined})),
        periods: summary && m.periods.length ? m.periods : undefined,
        percentDecimals: m.percentDecimals,
        sortColumn: m.sortColumn || undefined,
        sortDirection: m.sortColumn ? m.sortDirection : undefined
      }
    };
  }

  /** A problem the server would refuse, said before sending */
  private problem(forSave: boolean): string {
    const m = this.model;
    if (forSave && !m.name.trim()) {
      return 'Give the report a name.';
    }
    if (forSave && m.visibility === 'GROUP' && !picked(m.aclGroup)) {
      return 'Choose the ACL group to share the report with.';
    }
    if (!this.profileId) {
      return 'Choose the profile the report groups the account by.';
    }
    if (!m.accountAtRunTime && !picked(m.account)) {
      return 'Choose the account, or let it be chosen at run time.';
    }
    if (!m.columns.length) {
      return 'Choose at least one column.';
    }
    if (m.endRule === 'FIXED' && !m.endDate || this.hasStartDate && m.startRule === 'FIXED' && !m.startDate) {
      return 'Enter the date, or pick a rule.';
    }
    return '';
  }

  save(): void {
    this.error = this.problem(true);
    if (this.error) {
      return;
    }
    this.saving = true;
    this.views.save(this.toDefinition()).pipe(finalize(() => this.saving = false)).subscribe({
      next: view => {
        const wasNew = this.isNew;
        this.saved = view;
        this.dirty = false;
        this.savedAnything = true;
        this.savedNote = wasNew ? 'Saved to My reports.' : 'Saved.';
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }


  back(): void {
    this.closed.emit(this.savedAnything);
  }

  /** Opens the saved report in its screen; the preview's account and benchmark stand in for what it leaves to run time */
  run(): void {
    const view = this.saved;
    if (!view || this.dirty) {
      return;
    }
    const c = {...view.criteria};
    const account = picked(this.previewAccount);
    const benchmark = picked(this.previewBenchmark);
    if (c.accountId == null) {
      if (!account) {
        this.error = 'Choose the account under Preview to run the report for.';
        return;
      }
      c.accountId = account.id;
      c.accountName = account.displayValue;
    }
    if (c.benchmarkId == null && benchmark) {
      c.benchmarkId = benchmark.id;
      c.benchmarkName = benchmark.displayValue;
    }
    this.error = '';
    this.links.open({...view, criteria: c});
  }

  /**
   * Makes the saved report into a PDF or Excel document and downloads it; the preview's account and benchmark stand in
   * for what it leaves to run time, as for Run
   */
  makeDocument(format: DocumentFormat): void {
    const view = this.saved;
    if (!view?.reportId || this.dirty || this.making) {
      return;
    }
    const c = view.criteria ?? {};
    const account = picked(this.previewAccount);
    const benchmark = picked(this.previewBenchmark);
    if (c.accountId == null && !account) {
      this.error = `Choose the account under Preview to make the ${FORMAT_LABELS[format]} file for.`;
      return;
    }
    this.error = '';
    this.savedNote = '';
    this.making = format;
    this.documents.createAndDownload(view.reportId, {
      format,
      accountId: c.accountId == null ? account?.id : undefined,
      benchmarkId: c.benchmarkId == null ? benchmark?.id : undefined
    }).pipe(finalize(() => this.making = null)).subscribe({
      next: document => this.savedNote = `Made ${document.fileName}.`,
      error: e => this.error = apiErrorMessage(e)
    });
  }

  get previewNeedsAccount(): boolean {
    return this.model.accountAtRunTime || !picked(this.model.account);
  }

  get previewNeedsBenchmark(): boolean {
    return !picked(this.model.benchmark);
  }

  runPreview(): void {
    this.previewError = this.problem(false);
    const account = picked(this.previewAccount);
    if (!this.previewError && this.previewNeedsAccount && !account) {
      this.previewError = 'Choose the account to preview the report for.';
    }
    if (this.previewError) {
      return;
    }
    this.previewing = true;
    this.preview = null;
    this.views.preview({
      definition: this.toDefinition(),
      accountId: this.previewNeedsAccount ? account!.id : undefined,
      benchmarkId: this.previewNeedsBenchmark ? picked(this.previewBenchmark)?.id : undefined
    }).pipe(finalize(() => this.previewing = false)).subscribe({
      next: run => this.preview = run,
      error: e => this.previewError = apiErrorMessage(e)
    });
  }

  private loadFields(): void {
    this.views.fields(this.model.reportType, this.profileId).subscribe({
      next: fields => this.fields = fields ?? [],
      error: () => this.fields = []
    });
  }

  private newModel(type: ReportType): BuilderModel {
    return {
      name: '', description: '', reportType: type, visibility: 'PRIVATE', aclGroup: null,
      accountAtRunTime: false, account: null, benchmark: null, profile: null,
      period: type === 'ATTRIBUTION' ? 'C' : type === 'HISTORY' ? 'M' : '',
      startRule: type === 'SUMMARY' ? RUN_TIME : 'START_OF_YEAR', startDate: '', startCount: 12,
      endRule: 'LAST_MONTH_END', endDate: '',
      filterSecurities: false, filterCategories: false,
      columns: defaultColumns(type), periods: type === 'SUMMARY' ? SUMMARY_PERIODS.map(p => p.key) : [],
      percentDecimals: 4, sortColumn: '', sortDirection: 'desc'
    };
  }

  toModel(view: ReportDefinition): BuilderModel {
    const c = view.criteria ?? {};
    const l = view.layout ?? {columns: []};
    const pick = (id?: number, name?: string) => id == null ? null : {id, displayValue: name ?? String(id)};
    return {
      name: view.name ?? '',
      description: view.description ?? '',
      reportType: view.reportType,
      visibility: view.visibility ?? 'PRIVATE',
      aclGroup: pick(view.aclGroupId, view.aclGroupName),
      accountAtRunTime: c.accountId == null,
      account: pick(c.accountId, c.accountName),
      benchmark: pick(c.benchmarkId, c.benchmarkName),
      profile: pick(c.profileId, c.profileName),
      period: c.period ?? '',
      startRule: c.startDate?.rule ?? RUN_TIME,
      startDate: c.startDate?.date ?? '',
      startCount: c.startDate?.count ?? 12,
      endRule: c.endDate?.rule ?? RUN_TIME,
      endDate: c.endDate?.date ?? '',
      filterSecurities: !!c.filterSecurities,
      filterCategories: !!c.filterCategories,
      columns: (l.columns ?? []).map(col => ({...col})),
      periods: view.reportType === 'SUMMARY' ? (l.periods?.length ? [...l.periods] : SUMMARY_PERIODS.map(p => p.key)) : [],
      percentDecimals: l.percentDecimals ?? 4,
      sortColumn: l.sortColumn ?? '',
      sortDirection: l.sortDirection ?? 'desc'
    };
  }

  trackColumn(_: number, column: ReportColumn): string {
    return columnId(column);
  }
}
