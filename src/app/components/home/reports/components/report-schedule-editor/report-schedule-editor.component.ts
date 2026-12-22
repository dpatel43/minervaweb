/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, DestroyRef, EventEmitter, Input, OnInit, Output, ViewChild} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {forkJoin, Subject} from 'rxjs';
import {debounceTime, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {
  DateRule,
  describeDates,
  describeRule,
  END_RULES,
  pickerValue,
  REPORT_TYPE_LABELS,
  ReportDefinition,
  START_RULES
} from '../../../pma/data/report-views/report-view';
import {ProfileRow} from '../../../pma/data/profile';
import {ProfileService} from '../../../pma/services/profile.service';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {
  browserTimeZone,
  COMMON_TIME_ZONES,
  describeSchedule,
  folderProblem,
  FREQUENCIES,
  ReportSchedule,
  ruleProblem,
  ScheduleDayKind,
  ScheduleFormat,
  ScheduleFrequency,
  ScheduleSettings,
  ScheduleTargetKind,
  suggestFolder,
  TARGET_KINDS,
  WEEKDAYS
} from '../../data/report-schedule';
import {ReportTemplate} from '../../data/report-template';
import {ReportScheduleService} from '../../services/report-schedule.service';
import {ReportTemplateService} from '../../services/report-template.service';
import {ScheduleRunsComponent} from '../schedule-runs/schedule-runs.component';

type Picked = { id: number; displayValue: string } | null;

const picked = (value: unknown): Picked =>
  value && typeof value === 'object' && 'id' in (value as object) ? value as Picked : null;

/** Rules a schedule may use: relative ones only, so each run gets its own dates */
export const SCHEDULE_END_RULES = END_RULES.filter(r => r.rule !== 'FIXED');
export const SCHEDULE_START_RULES = START_RULES.filter(r => r.rule !== 'FIXED');

export interface ScheduleModel {
  name: string;
  active: boolean;
  source: 'REPORT' | 'TEMPLATE';
  reportId: number | null;
  templateId: number | null;
  format: ScheduleFormat;
  targetKind: ScheduleTargetKind;
  account: Picked;
  profileId: number | null;
  benchmark: Picked;
  ownDates: boolean;
  startRule: string;
  startCount: number;
  endRule: string;
  frequency: ScheduleFrequency;
  dayKind: ScheduleDayKind;
  dayNo: number;
  runTime: string;
  timeZone: string;
  sftpFolder: string;
}

/**
 * A report schedule's editor, opened in place of the lists: what it makes (a saved report as PDF or Excel, or a
 * template's PDF), for whom (an account, a profile's accounts or a composite's members), which dates (the report's
 * rules or its own, counted from each run's date), when (a frequency, a day and a time in a time zone) and the folder
 * on the SFTP server. A saved schedule shows its runs below. Without MANAGE_REPORT_SCHEDULES it is read-only.
 */
@Component({
  selector: 'app-report-schedule-editor',
  templateUrl: './report-schedule-editor.component.html',
  styleUrls: ['../report-builder/report-builder.component.css', './report-schedule-editor.component.css'],
  standalone: false
})
export class ReportScheduleEditorComponent implements OnInit {

  /** null = a new schedule */
  @Input() scheduleId: number | null = null;
  /** true when something was saved, so the list reloads */
  @Output() closed = new EventEmitter<boolean>();
  @ViewChild(ScheduleRunsComponent) private runs?: ScheduleRunsComponent;

  readonly frequencies = FREQUENCIES;
  readonly weekdays = WEEKDAYS;
  readonly targetKinds = TARGET_KINDS;
  readonly endRules = SCHEDULE_END_RULES;
  readonly startRules = SCHEDULE_START_RULES;
  readonly timeZones = COMMON_TIME_ZONES;
  readonly typeLabels = REPORT_TYPE_LABELS as Record<string, string>;

  model: ScheduleModel = ReportScheduleEditorComponent.empty();
  saved: ReportSchedule | null = null;
  canManage = false;
  loading = false;
  saving = false;
  running = false;
  dirty = false;
  error = '';
  savedNote = '';
  /** The folder still follows the name (a new schedule whose folder wasn't typed) */
  private folderFollowsName = true;
  /** Something was saved or run: the list reloads on Back */
  private changedSomething = false;
  settings: ScheduleSettings | null = null;

  reportOptions: ReportDefinition[] = [];
  templateOptions: ReportTemplate[] = [];
  profiles: ProfileRow[] = [];
  sourceText = '';
  optionsError = '';
  private readonly sourceSearch$ = new Subject<string>();

  constructor(private schedules: ReportScheduleService, private views: ReportViewService, private templates: ReportTemplateService,
              private profileService: ProfileService, private access: AccessService, private destroyRef: DestroyRef) {
  }

  static empty(): ScheduleModel {
    return {
      name: '', active: true, source: 'REPORT', reportId: null, templateId: null, format: 'PDF',
      targetKind: 'ACCOUNT', account: null, profileId: null, benchmark: null,
      ownDates: false, startRule: 'START_OF_MONTH', startCount: 12, endRule: 'LAST_MONTH_END',
      frequency: 'MONTHLY', dayKind: 'BUSINESS', dayNo: 3, runTime: '07:00', timeZone: browserTimeZone(), sftpFolder: ''
    };
  }

  ngOnInit(): void {
    this.access.can$(Actions.MANAGE_REPORT_SCHEDULES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(can => this.canManage = can);
    this.schedules.settings().subscribe({next: s => this.settings = s, error: () => this.settings = null});
    this.profileService.findProfiles({}, {page: 0, size: 200, sort: '', direction: ''}).subscribe({
      next: page => this.profiles = page.content ?? [],
      error: e => this.optionsError = apiErrorMessage(e)
    });
    this.sourceSearch$.pipe(
      debounceTime(300),
      switchMap(text => forkJoin([this.views.findReports('mine', {text}, 0, 100), this.views.findReports('shared', {text}, 0, 100),
        this.templates.find('any', text, 0, 100)])),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: ([mine, shared, templates]) => {
        this.optionsError = '';
        this.reportOptions = [...(mine.content ?? []), ...(shared.content ?? [])].sort((a, b) => a.name.localeCompare(b.name));
        this.templateOptions = templates.content ?? [];
      },
      error: e => this.optionsError = apiErrorMessage(e)
    });
    this.sourceSearch$.next('');
    if (this.scheduleId == null) {
      return;
    }
    this.loading = true;
    this.schedules.findOne(this.scheduleId).pipe(finalize(() => this.loading = false)).subscribe({
      next: s => this.take(s),
      error: e => this.error = apiErrorMessage(e)
    });
  }

  get isNew(): boolean {
    return this.saved?.scheduleId == null;
  }

  get readOnly(): boolean {
    return !this.canManage;
  }

  get title(): string {
    return this.isNew ? 'New schedule' : this.saved!.name;
  }

  /** Who the runs make the files as, when it isn't the user */
  get ownerNote(): string {
    if (!this.saved || this.saved.mine || this.isNew) {
      return '';
    }
    return `Runs as ${this.saved.ownerName ?? 'its owner'}: the files are made with what they may open.`
      + (this.canManage ? ' Saving makes you its owner.' : '');
  }

  onSourceSearch(text: string): void {
    this.sourceText = text;
    this.sourceSearch$.next(text);
  }

  /** The picked report, if it is among the options (or the saved one) */
  get report(): ReportDefinition | undefined {
    return this.model.reportId == null ? undefined : this.reportOptions.find(r => r.reportId === this.model.reportId);
  }

  get template(): ReportTemplate | undefined {
    return this.model.templateId == null ? undefined : this.templateOptions.find(t => t.templateId === this.model.templateId);
  }

  /** The saved report or template, when the options (searched) don't hold it */
  get savedSourceName(): string {
    if (!this.saved) {
      return '';
    }
    return (this.model.source === 'REPORT' ? this.saved.reportName : this.saved.templateName) ?? '';
  }

  get isSummary(): boolean {
    const type = this.model.source === 'REPORT' ? this.report?.reportType ?? this.saved?.reportType : undefined;
    return type === 'SUMMARY';
  }

  /** The source's own dates in words, or '' when it has none to use */
  get sourceDatesText(): string {
    if (this.model.source === 'REPORT') {
      const r = this.report;
      return r?.criteria?.endDate ? describeDates(r) : '';
    }
    const t = this.template;
    if (!t?.criteria?.endDate) {
      return '';
    }
    return `${describeRule(t.criteria.startDate) || 'chosen when made'} to ${describeRule(t.criteria.endDate).toLowerCase()}`;
  }

  get ruleText(): string {
    return describeSchedule(this.model);
  }

  /** Where a run's files go: the root, the folder, the run date, the file */
  get pathPreview(): string {
    const root = this.settings?.root ?? '/outbound/reports';
    const folder = this.model.sftpFolder.trim().replace(/^\/+|\/+$/g, '') || '…';
    const name = (this.model.source === 'REPORT' ? this.report?.name : this.template?.name) ?? this.savedSourceName ?? 'Report';
    const ext = this.model.format === 'XLSX' ? 'xlsx' : 'pdf';
    return `${root}/${folder}/<run date>/${name || 'Report'} - <account code> - <end date>.${ext}`;
  }

  changed(): void {
    this.dirty = true;
    this.savedNote = '';
  }

  onNameChange(name: string): void {
    this.model.name = name;
    if (this.folderFollowsName) {
      this.model.sftpFolder = name.trim() ? suggestFolder(name) : '';
    }
    this.changed();
  }

  onFolderChange(folder: string): void {
    this.model.sftpFolder = folder;
    this.folderFollowsName = false;
    this.changed();
  }

  onSourceChange(source: 'REPORT' | 'TEMPLATE'): void {
    this.model.source = source;
    if (source === 'TEMPLATE') {
      this.model.format = 'PDF';
    }
    this.changed();
  }

  onFrequencyChange(frequency: ScheduleFrequency): void {
    this.model.frequency = frequency;
    if (frequency === 'WEEKLY' && (this.model.dayNo < 1 || this.model.dayNo > 7)) {
      this.model.dayNo = 1;
    }
    this.changed();
  }

  onDayKindChange(kind: ScheduleDayKind): void {
    this.model.dayKind = kind;
    if (kind === 'BUSINESS') {
      this.model.dayNo = Math.min(this.model.dayNo, 20);
    }
    this.changed();
  }

  /** What to fix before saving, or '' (the server checks it all again) */
  problem(): string {
    const m = this.model;
    if (!m.name.trim()) {
      return 'Give the schedule a name.';
    }
    if (m.source === 'REPORT' ? m.reportId == null : m.templateId == null) {
      return m.source === 'REPORT' ? 'Pick the saved report to send.' : 'Pick the template to send.';
    }
    if (m.targetKind === 'PROFILE' ? m.profileId == null : !picked(m.account)) {
      return m.targetKind === 'PROFILE' ? 'Pick the profile.' : `Pick the ${m.targetKind === 'COMPOSITE' ? 'composite' : 'account'} from the list.`;
    }
    const source = m.source === 'REPORT' ? this.report : this.template;
    if (!m.ownDates && source?.criteria && !this.sourceDatesText) {
      return `The ${m.source === 'REPORT' ? 'report' : 'template'} leaves its dates to be chosen: give the schedule its own.`;
    }
    if (m.benchmark && !picked(m.benchmark)) {
      return 'Pick the benchmark from the list, or leave it empty.';
    }
    if (m.ownDates && m.startRule.endsWith('_BACK') && !(m.startCount >= 1)) {
      return 'Give how many months or years back.';
    }
    return ruleProblem(m) || folderProblem(m.sftpFolder);
  }

  save(): void {
    const problem = this.problem();
    if (problem) {
      this.error = problem;
      return;
    }
    this.error = '';
    this.saving = true;
    this.schedules.save(this.toApi()).pipe(finalize(() => this.saving = false)).subscribe({
      next: s => {
        this.take(s);
        this.savedNote = 'Saved. ' + this.nextRunNote(s);
        this.changedSomething = true;
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  private nextRunNote(s: ReportSchedule): string {
    if (!s.active) {
      return 'It is off: it runs only with Run now.';
    }
    return s.nextRunAt ? `Next run ${new Date(s.nextRunAt).toLocaleString()}.` : '';
  }

  runNow(): void {
    if (!this.saved?.scheduleId) {
      return;
    }
    this.error = '';
    this.savedNote = '';
    this.running = true;
    this.schedules.runNow(this.saved.scheduleId).pipe(finalize(() => this.running = false)).subscribe({
      next: run => {
        this.savedNote = run.status === 'FAILED' ? `The run couldn't start: ${run.message ?? ''}` : `Run started for ${run.itemCount} `
          + (run.itemCount === 1 ? 'account.' : 'accounts.');
        this.changedSomething = true;
        this.runs?.reload();
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  back(): void {
    this.closed.emit(this.changedSomething);
  }

  /** Fills the form from the API's schedule */
  take(s: ReportSchedule): void {
    this.saved = s;
    const own = !!s.endDate;
    this.model = {
      name: s.name,
      active: s.active,
      source: s.templateId != null ? 'TEMPLATE' : 'REPORT',
      reportId: s.reportId ?? null,
      templateId: s.templateId ?? null,
      format: s.format,
      targetKind: s.targetKind,
      account: s.targetKind === 'PROFILE' ? null : pickerValue(s.targetId ?? undefined, s.targetName ?? s.targetCode),
      profileId: s.targetKind === 'PROFILE' ? s.targetId ?? null : null,
      benchmark: pickerValue(s.benchmarkId ?? undefined, s.benchmarkName ?? s.benchmarkCode),
      ownDates: own,
      startRule: s.startDate?.rule ?? 'START_OF_MONTH',
      startCount: s.startDate?.count ?? 12,
      endRule: s.endDate?.rule ?? 'LAST_MONTH_END',
      frequency: s.frequency,
      dayKind: s.dayKind ?? 'BUSINESS',
      dayNo: s.dayNo ?? 1,
      runTime: s.runTime,
      timeZone: s.timeZone,
      sftpFolder: s.sftpFolder
    };
    this.folderFollowsName = false;
    this.dirty = false;
    // the saved source may be out of the first 100 options: keep it pickable
    if (s.reportId != null && !this.reportOptions.some(r => r.reportId === s.reportId) && s.reportName) {
      this.reportOptions = [{reportId: s.reportId, name: s.reportName, reportType: s.reportType} as ReportDefinition, ...this.reportOptions];
    }
    if (s.templateId != null && !this.templateOptions.some(t => t.templateId === s.templateId) && s.templateName) {
      this.templateOptions = [{templateId: s.templateId, name: s.templateName, sections: []} as unknown as ReportTemplate, ...this.templateOptions];
    }
  }

  toApi(): ReportSchedule {
    const m = this.model;
    const rule = (name: string, isStart: boolean): DateRule => name.endsWith('_BACK') && isStart
      ? {rule: name, count: m.startCount} : {rule: name};
    const weekly = m.frequency === 'WEEKLY';
    const daily = m.frequency === 'DAILY';
    return {
      scheduleId: this.saved?.scheduleId,
      version: this.saved?.version,
      name: m.name.trim(),
      active: m.active,
      reportId: m.source === 'REPORT' ? m.reportId : null,
      templateId: m.source === 'TEMPLATE' ? m.templateId : null,
      format: m.source === 'TEMPLATE' ? 'PDF' : m.format,
      targetKind: m.targetKind,
      targetId: m.targetKind === 'PROFILE' ? m.profileId : picked(m.account)?.id ?? null,
      benchmarkId: picked(m.benchmark)?.id ?? null,
      startDate: m.ownDates && !this.isSummary ? rule(m.startRule, true) : null,
      endDate: m.ownDates ? rule(m.endRule, false) : null,
      frequency: m.frequency,
      dayKind: daily || weekly ? null : m.dayKind,
      dayNo: daily ? null : m.dayNo,
      runTime: m.runTime,
      timeZone: m.timeZone.trim(),
      sftpFolder: m.sftpFolder.trim()
    };
  }

  /** The days a MONTHLY or QUARTERLY schedule may run on */
  get dayNumbers(): number[] {
    const max = this.model.dayKind === 'BUSINESS' ? 20 : 31;
    return Array.from({length: max}, (_, i) => i + 1);
  }

  profileLabel(p: ProfileRow): string {
    return `${p.name} (${p.accountCount} ${p.accountCount === 1 ? 'account' : 'accounts'})`;
  }

  needsCount(rule: string): boolean {
    return rule.endsWith('_BACK');
  }
}
