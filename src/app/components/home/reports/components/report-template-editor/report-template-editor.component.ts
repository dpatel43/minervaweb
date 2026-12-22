/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, DestroyRef, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {forkJoin, Subject} from 'rxjs';
import {debounceTime, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {
  DateRule,
  END_RULES,
  fieldLabel,
  pickerValue,
  REPORT_TYPE_LABELS,
  ReportDefinition,
  START_RULES,
  SUMMARY_PERIODS,
  Visibility
} from '../../../pma/data/report-views/report-view';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportDocument} from '../../data/report-document';
import {
  CHART_KINDS,
  ChartKind,
  MAX_SECTIONS,
  MAX_TILES,
  newSection,
  PLACEHOLDERS,
  ReportTemplate,
  reportTypesFor,
  SECTION_KINDS,
  SECTION_LABELS,
  SectionKind,
  sectionSummary,
  TemplateSection,
  TILE_SIDES,
  TileSide,
  unknownPlaceholders
} from '../../data/report-template';
import {ReportTemplateService} from '../../services/report-template.service';

type Picked = { id: number; displayValue: string } | null;

const picked = (value: unknown): Picked =>
  value && typeof value === 'object' && 'id' in (value as object) ? value as Picked : null;

/** No date rule: the date is chosen when the PDF is made */
export const WHEN_MADE = '';

/** The editor's working copy of a template */
export interface TemplateModel {
  name: string;
  description: string;
  visibility: Visibility;
  aclGroup: Picked;
  account: Picked;
  benchmark: Picked;
  startRule: string;
  startDate: string;
  startCount: number;
  endRule: string;
  endDate: string;
  sections: TemplateSection[];
}

/** A line of the pack outline: roughly how the sections fall into pages */
export interface OutlineLine {
  label: string;
  note: string;
}

/**
 * A document template's editor, opened in place of the lists: the template's name, sharing, account and dates on top;
 * its sections on the left (add, select, reorder, remove); the selected section's settings in the middle, a chart with a
 * preview drawn by the server; and on the right how the pack falls into pages. Make PDF needs it saved and unchanged.
 */
@Component({
  selector: 'app-report-template-editor',
  templateUrl: './report-template-editor.component.html',
  styleUrls: ['../report-builder/report-builder.component.css', './report-template-editor.component.css'],
  standalone: false
})
export class ReportTemplateEditorComponent implements OnInit, OnDestroy {
  @Input() templateId: number | null = null;
  @Output() closed = new EventEmitter<boolean>();

  readonly sectionKinds = SECTION_KINDS;
  readonly sectionLabels = SECTION_LABELS;
  readonly chartKinds = CHART_KINDS;
  readonly tileSides = TILE_SIDES;
  readonly placeholders = PLACEHOLDERS;
  readonly typeLabels = REPORT_TYPE_LABELS;
  readonly summaryPeriods = SUMMARY_PERIODS;
  readonly endRules = [{rule: WHEN_MADE, label: 'Chosen when made'}, ...END_RULES];
  readonly startRules = [{rule: WHEN_MADE, label: 'Chosen when made'}, ...START_RULES];
  readonly maxSections = MAX_SECTIONS;
  readonly maxTiles = MAX_TILES;
  readonly summary = sectionSummary;
  /** What a line chart or bars show when the section names no field, as the server has it */
  readonly defaultChartField = 'BaseTotalRor';

  model: TemplateModel = emptyModel();
  saved: ReportTemplate | null = null;
  selected = 0;
  loading = false;
  saving = false;
  dirty = false;
  error = '';
  savedNote = '';
  makingPdf = false;
  private savedAnything = false;

  /** The saved reports offered to sections, searched by name */
  reportOptions: ReportDefinition[] = [];
  reportSearch = '';
  reportsError = '';
  private readonly reportSearch$ = new Subject<string>();
  /** The reports sections use, read once each, for their columns */
  private readonly reports = new Map<number, ReportDefinition>();
  /** Per report: the fields that are percentages */
  private readonly percentFields = new Map<number, Set<string>>();

  previewAccount: Picked = null;
  previewBenchmark: Picked = null;
  previewStart = '';
  previewEnd = '';
  previewUrl: string | null = null;
  previewing = false;
  previewError = '';

  constructor(private templates: ReportTemplateService, private views: ReportViewService, private destroyRef: DestroyRef) {
  }

  ngOnInit(): void {
    this.reportSearch$.pipe(
      debounceTime(300),
      switchMap(text => forkJoin([this.views.findReports('mine', {text}, 0, 100), this.views.findReports('shared', {text}, 0, 100)])),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: ([mine, shared]) => {
        this.reportsError = '';
        this.reportOptions = [...(mine.content ?? []), ...(shared.content ?? [])].sort((a, b) => a.name.localeCompare(b.name));
      },
      error: e => this.reportsError = apiErrorMessage(e)
    });
    this.reportSearch$.next('');
    if (this.templateId == null) {
      this.select(0);
      return;
    }
    this.loading = true;
    this.templates.findOne(this.templateId).pipe(finalize(() => this.loading = false)).subscribe({
      next: t => this.take(t),
      error: e => this.error = apiErrorMessage(e)
    });
  }

  ngOnDestroy(): void {
    this.clearPreview();
  }

  get isNew(): boolean {
    return !this.saved?.templateId;
  }

  get readOnly(): boolean {
    return !!this.saved && !this.saved.mine && !this.saved.editable;
  }

  get title(): string {
    return this.isNew ? 'New template' : this.saved!.name;
  }

  get ownerNote(): string {
    if (!this.saved || this.saved.mine) {
      return '';
    }
    return this.readOnly ? `${this.saved.ownerName} made this template and shares it with you: copy it from the list to change your own.`
      : `${this.saved.ownerName} made this template; your changes keep it theirs.`;
  }

  get section(): TemplateSection | undefined {
    return this.model.sections[this.selected];
  }

  get hasCover(): boolean {
    return this.model.sections[0]?.kind === 'COVER';
  }

  changed(): void {
    this.dirty = true;
    this.savedNote = '';
  }

  /** Puts a template read or saved into the editor */
  private take(t: ReportTemplate): void {
    this.saved = t;
    const c = t.criteria ?? {};
    this.model = {
      name: t.name,
      description: t.description ?? '',
      visibility: t.visibility,
      aclGroup: pickerValue(t.aclGroupId ?? undefined, t.aclGroupName),
      account: pickerValue(c.accountId, c.accountName),
      benchmark: pickerValue(c.benchmarkId, c.benchmarkName),
      startRule: c.startDate?.rule ?? WHEN_MADE,
      startDate: c.startDate?.date ?? '',
      startCount: c.startDate?.count ?? 3,
      endRule: c.endDate?.rule ?? WHEN_MADE,
      endDate: c.endDate?.date ?? '',
      sections: (t.sections ?? []).map(s => ({...s, tiles: s.tiles?.map(tile => ({...tile}))}))
    };
    this.previewAccount = this.previewAccount ?? pickerValue(c.accountId, c.accountName);
    this.previewBenchmark = this.previewBenchmark ?? pickerValue(c.benchmarkId, c.benchmarkName);
    this.previewStart = this.previewStart || (c.resolvedStartDate ?? '');
    this.previewEnd = this.previewEnd || (c.resolvedEndDate ?? '');
    this.dirty = false;
    this.select(Math.min(this.selected, Math.max(0, this.model.sections.length - 1)));
  }

  // Sections

  select(index: number): void {
    this.selected = index;
    this.clearPreview();
    const s = this.section;
    if (s?.reportId != null) {
      this.loadReport(s.reportId);
    }
  }

  canAdd(kind: SectionKind): boolean {
    return this.model.sections.length < MAX_SECTIONS && (kind !== 'COVER' || !this.hasCover);
  }

  /** A cover goes first; any other kind after the selected section */
  add(kind: SectionKind): void {
    if (!this.canAdd(kind)) {
      return;
    }
    const at = kind === 'COVER' ? 0 : this.model.sections.length ? this.selected + 1 : 0;
    this.model.sections.splice(at, 0, newSection(kind));
    this.select(at);
    this.changed();
  }

  canMove(index: number, by: -1 | 1): boolean {
    const to = index + by;
    const s = this.model.sections;
    return to >= 0 && to < s.length && s[index].kind !== 'COVER' && s[to].kind !== 'COVER';
  }

  move(index: number, by: -1 | 1): void {
    if (!this.canMove(index, by)) {
      return;
    }
    const [s] = this.model.sections.splice(index, 1);
    this.model.sections.splice(index + by, 0, s);
    this.selected = index + by;
    this.changed();
  }

  remove(index: number): void {
    this.model.sections.splice(index, 1);
    this.select(Math.min(index, Math.max(0, this.model.sections.length - 1)));
    this.changed();
  }

  // Reports a section reads

  onReportSearch(text: string): void {
    this.reportSearch = text;
    this.reportSearch$.next(text);
  }

  /** The reports a section may show: of the types its kind reads, and always the one it has */
  reportsFor(section: TemplateSection): ReportDefinition[] {
    const types = reportTypesFor(section);
    const options = this.reportOptions.filter(r => types.includes(r.reportType));
    if (section.reportId != null && !options.some(r => r.reportId === section.reportId)) {
      const own = this.reports.get(section.reportId);
      options.unshift(own ?? {reportId: section.reportId, name: section.reportName ?? `Report ${section.reportId}`,
        reportType: section.reportType ?? types[0], visibility: 'PRIVATE', criteria: {}, layout: {columns: []}});
    }
    return options;
  }

  onReportChange(section: TemplateSection, reportId: number | null): void {
    section.reportId = reportId ?? undefined;
    const report = reportId == null ? undefined : this.reportOptions.find(r => r.reportId === reportId);
    section.reportName = report?.name;
    section.reportType = report?.reportType;
    if (section.kind === 'FIGURES') {
      section.tiles = [];
    }
    if (section.kind === 'CHART') {
      section.field = undefined;
    }
    if (reportId != null) {
      this.loadReport(reportId, section);
    }
    this.clearPreview();
    this.changed();
  }

  /** Reads a report's columns once; a new figures section gets its first column as a tile */
  private loadReport(reportId: number, fill?: TemplateSection): void {
    const fillTiles = (report: ReportDefinition) => {
      if (fill?.kind === 'FIGURES' && !fill.tiles?.length && report.layout.columns.length) {
        fill.tiles = [this.defaultTile(report)];
      }
    };
    const known = this.reports.get(reportId);
    if (known) {
      fillTiles(known);
      return;
    }
    this.views.findView(reportId).subscribe({
      next: report => {
        this.reports.set(reportId, report);
        fillTiles(report);
        this.views.fields(report.reportType, report.criteria?.profileId).subscribe({
          next: fields => this.percentFields.set(reportId, new Set(fields.filter(f => f.percent).map(f => f.name))),
          error: () => this.views.forgetFields(report.reportType, report.criteria?.profileId)
        });
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  report(section: TemplateSection): ReportDefinition | undefined {
    return section.reportId == null ? undefined : this.reports.get(section.reportId);
  }

  // Key figures

  /** The fields the section's report shows, on either side */
  tileFields(section: TemplateSection): string[] {
    const columns = this.report(section)?.layout.columns ?? [];
    return [...new Set(columns.map(c => c.field))];
  }

  fieldLabel(field: string): string {
    return fieldLabel(field);
  }

  /** The sides the report has the field for: the difference needs both */
  sidesFor(section: TemplateSection, field: string): { side: TileSide; label: string }[] {
    const columns = this.report(section)?.layout.columns ?? [];
    const has = (side: string) => columns.some(c => c.field === field && c.side === side);
    return TILE_SIDES.filter(s => s.side === 'DIFFERENCE' ? has('ACCOUNT') && has('BENCHMARK') : has(s.side));
  }

  /** Summary's periods for a tile: the report's, or every one */
  tilePeriods(section: TemplateSection): { key: string; label: string }[] {
    const periods = this.report(section)?.layout.periods;
    return periods?.length ? SUMMARY_PERIODS.filter(p => periods.includes(p.key)) : SUMMARY_PERIODS;
  }

  private defaultTile(report: ReportDefinition): { field: string; side: TileSide; period?: string } {
    const column = report.layout.columns.find(c => c.side === 'ACCOUNT') ?? report.layout.columns[0];
    const periods = report.layout.periods?.length ? report.layout.periods : SUMMARY_PERIODS.map(p => p.key);
    return {field: column.field, side: column.side, period: report.reportType === 'SUMMARY' ? periods[periods.length - 1] : undefined};
  }

  addTile(section: TemplateSection): void {
    const report = this.report(section);
    if (!report || (section.tiles?.length ?? 0) >= MAX_TILES || !report.layout.columns.length) {
      return;
    }
    section.tiles = [...(section.tiles ?? []), this.defaultTile(report)];
    this.changed();
  }

  removeTile(section: TemplateSection, index: number): void {
    section.tiles!.splice(index, 1);
    this.changed();
  }

  onTileField(section: TemplateSection, index: number, field: string): void {
    const tile = section.tiles![index];
    tile.field = field;
    const sides = this.sidesFor(section, field);
    if (!sides.some(s => s.side === tile.side)) {
      tile.side = sides[0]?.side ?? 'ACCOUNT';
    }
    this.changed();
  }

  // Charts

  chartKindAllowed(section: TemplateSection, kind: ChartKind): boolean {
    return section.reportType == null || CHART_KINDS.find(c => c.kind === kind)!.reportType === section.reportType;
  }

  onChartKind(section: TemplateSection, kind: ChartKind): void {
    section.chartKind = kind;
    if (!this.chartKindAllowed(section, kind)) {
      section.reportId = undefined;
      section.reportName = undefined;
      section.reportType = undefined;
    }
    section.field = undefined;
    this.clearPreview();
    this.changed();
  }

  /** A line chart or bars show a return: the report's percentage columns of the portfolio */
  chartFields(section: TemplateSection): string[] {
    const report = this.report(section);
    const percent = section.reportId == null ? undefined : this.percentFields.get(section.reportId);
    const fields = [...new Set((report?.layout.columns ?? [])
      .filter(c => c.side === 'ACCOUNT' && (!percent || percent.has(c.field))).map(c => c.field))];
    // The one in use stays offered (the report not read yet, or the column since removed)
    const current = section.field ?? this.defaultChartField;
    return fields.includes(current) ? fields : [current, ...fields];
  }

  previewChart(): void {
    const section = this.section;
    if (!section || section.kind !== 'CHART') {
      return;
    }
    const account = picked(this.previewAccount);
    if (!section.reportId) {
      this.previewError = 'Choose the saved report the chart shows.';
      return;
    }
    if (!account) {
      this.previewError = 'Choose an account to draw the preview for.';
      return;
    }
    this.previewError = '';
    this.previewing = true;
    this.templates.chartPreview(section, {
      accountId: account.id, benchmarkId: picked(this.previewBenchmark)?.id,
      startDate: this.previewStart || undefined, endDate: this.previewEnd || undefined
    }).pipe(finalize(() => this.previewing = false)).subscribe({
      next: blob => {
        this.clearPreview();
        this.previewUrl = URL.createObjectURL(blob);
      },
      error: e => this.previewError = apiErrorMessage(e)
    });
  }

  private clearPreview(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
    }
    this.previewUrl = null;
    this.previewError = '';
  }

  // Text

  /** Puts a placeholder at the cursor of the text box it is for */
  insertPlaceholder(section: TemplateSection, key: 'text' | 'preparedFor' | 'subtitle', box: HTMLTextAreaElement | HTMLInputElement,
                    name: string): void {
    const value = section[key] ?? '';
    const start = box.selectionStart ?? value.length;
    const end = box.selectionEnd ?? start;
    const token = `{{${name}}}`;
    section[key] = value.slice(0, start) + token + value.slice(end);
    this.changed();
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(start + token.length, start + token.length);
    });
  }

  unknownIn(section: TemplateSection): string[] {
    return ([] as string[]).concat(...[section.heading, section.subtitle, section.preparedFor, section.text].map(t => unknownPlaceholders(t)));
  }

  /** The note under a section with a placeholder the server won't know */
  unknownNote(section: TemplateSection): string {
    const unknown = this.unknownIn(section);
    return unknown.length ? `{{${unknown[0]}}} isn't a placeholder: use the Insert buttons.` : '';
  }

  readonly preparedForHint = 'Optional, e.g. the {{account.name}} investment committee';

  // The pack

  /** Roughly how the pack falls into pages: a cover on its own, a wide table on landscape pages, the disclaimer last */
  get outline(): OutlineLine[] {
    const lines: OutlineLine[] = [];
    const sections = this.model.sections;
    sections.forEach((s, i) => {
      let note = SECTION_LABELS[s.kind];
      if (s.kind === 'COVER') {
        note = sections.length - 1 >= 3 ? 'Its own page, with contents' : 'Its own page';
      } else if (s.kind === 'TABLE') {
        const wide = s.reportType === 'HISTORY' || s.reportType === 'ATTRIBUTION';
        note = wide ? 'Landscape pages' : s.newPage ? 'Starts a new page' : 'Table';
      } else if (s.kind === 'CHART') {
        note = s.height === 'FULL' ? 'Chart, a whole page' : 'Chart, half a page';
      }
      lines.push({label: `${i + 1}. ${sectionSummary(s)}`, note});
    });
    lines.push({label: 'Disclaimer', note: "The branding's, always last"});
    return lines;
  }

  // Saving

  private rule(rule: string, date: string, count: number): DateRule | undefined {
    return rule === WHEN_MADE ? undefined : rule === 'FIXED' ? {rule, date}
      : rule === 'MONTHS_BACK' || rule === 'YEARS_BACK' ? {rule, count: Number(count)} : {rule};
  }

  ruleHasCount(rule: string): boolean {
    return rule === 'MONTHS_BACK' || rule === 'YEARS_BACK';
  }

  toTemplate(): ReportTemplate {
    const m = this.model;
    return {
      templateId: this.saved?.templateId,
      version: this.saved?.version,
      name: m.name.trim(),
      description: m.description.trim() || undefined,
      visibility: m.visibility,
      aclGroupId: picked(m.aclGroup)?.id ?? null,
      criteria: {
        accountId: picked(m.account)?.id,
        benchmarkId: picked(m.benchmark)?.id,
        startDate: this.rule(m.startRule, m.startDate, m.startCount),
        endDate: this.rule(m.endRule, m.endDate, 0)
      },
      sections: m.sections
    };
  }

  /** A problem the server would refuse, said before sending; the section with it is selected */
  problem(): string {
    const m = this.model;
    if (!m.name.trim()) {
      return 'Give the template a name.';
    }
    if (m.visibility === 'GROUP' && !picked(m.aclGroup)) {
      return 'Choose the ACL group to share the template with.';
    }
    if (m.account && !picked(m.account) || m.benchmark && !picked(m.benchmark)) {
      return 'Pick the account and benchmark from the lists, or leave them empty.';
    }
    if (m.endRule === 'FIXED' && !m.endDate || m.startRule === 'FIXED' && !m.startDate) {
      return 'Enter the date, or pick a rule.';
    }
    if (!m.sections.length) {
      return 'Add at least one section.';
    }
    for (let i = 0; i < m.sections.length; i++) {
      const s = m.sections[i];
      const say = (text: string) => {
        this.select(i);
        return `Section ${i + 1}: ${text}`;
      };
      if (reportTypesFor(s).length && s.reportId == null) {
        return say('choose the saved report it shows.');
      }
      if (s.kind === 'COVER' && !s.heading?.trim()) {
        return say('give the cover a title.');
      }
      if (s.kind === 'TEXT' && !s.text?.trim()) {
        return say('write its text.');
      }
      if (s.kind === 'FIGURES' && !s.tiles?.length) {
        return say('add at least one figure.');
      }
      const unknown = this.unknownIn(s);
      if (unknown.length) {
        return say(`{{${unknown[0]}}} isn't a placeholder.`);
      }
    }
    return '';
  }

  save(): void {
    this.error = this.problem();
    if (this.error || this.readOnly) {
      return;
    }
    this.saving = true;
    const wasNew = this.isNew;
    this.templates.save(this.toTemplate()).pipe(finalize(() => this.saving = false)).subscribe({
      next: t => {
        this.take(t);
        this.savedAnything = true;
        this.savedNote = wasNew ? 'Saved.' : 'Saved.';
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  onMade(document: ReportDocument | null): void {
    this.makingPdf = false;
    if (document) {
      this.savedNote = `Made ${document.fileName}. Documents lists it too.`;
    }
  }

  back(): void {
    this.closed.emit(this.savedAnything);
  }
}

function emptyModel(): TemplateModel {
  return {
    name: '', description: '', visibility: 'PRIVATE', aclGroup: null, account: null, benchmark: null,
    startRule: 'START_OF_QUARTER', startDate: '', startCount: 3, endRule: 'LAST_QUARTER_END', endDate: '',
    sections: [newSection('COVER'), newSection('FIGURES'), newSection('TABLE')]
  };
}
