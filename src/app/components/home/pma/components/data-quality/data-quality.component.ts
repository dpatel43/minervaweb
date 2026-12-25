/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {formatDate} from '@angular/common';
import {Component, EventEmitter, Inject, LOCALE_ID, OnDestroy, OnInit, Output, ViewChild} from '@angular/core';
import {FormBuilder, FormGroup, UntypedFormControl, Validators} from '@angular/forms';
import {forkJoin, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {
  BREAK_STATUSES, BreakAccount, BreakStatus, DataQualityRun, DataQualitySummary, DataQualityTrendPoint, frequencyName, levelName, runScope,
  RULE_FREQUENCIES, RuleFrequency, RuleSummary, RuleValue
} from '../../data/data-quality';
import {DataQualityRuleService} from '../../services/data-quality-rule.service';
import {DataQualityService} from '../../services/data-quality.service';
import {DqBreakAccountsComponent, DqQuery} from './dq-break-accounts/dq-break-accounts.component';
import {DqBreaksComponent} from './dq-breaks/dq-breaks.component';
import {DqRunsComponent} from './dq-runs/dq-runs.component';

export const TREND_POINTS = 30;

/** yyyy-MM-dd as a local date, not shifted by the time zone */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * PMA > Data Quality: the breaks the data quality rules found for a date (a month for Monthly rules). Tiles count
 * them by status, cards show them per rule and over the last checked dates, and the recent runs can be followed or
 * started. Below, the accounts with breaks drill down to an account's breaks, where they are approved or reopened
 * with a comment and each break's history is kept.
 */
@Component({
  selector: 'app-data-quality',
  templateUrl: './data-quality.component.html',
  styleUrls: ['./data-quality.component.css'],
  standalone: false
})
export class DataQualityComponent implements OnInit, OnDestroy {
  @ViewChild(DqRunsComponent) private runsCard?: DqRunsComponent;
  /** A rule's edit link (the rule card or a break's panel): the workspace opens it in Rules */
  @Output() editRule = new EventEmitter<number>();
  @ViewChild(DqBreakAccountsComponent) private accountList?: DqBreakAccountsComponent;
  @ViewChild(DqBreaksComponent) private breakList?: DqBreaksComponent;

  readonly frequencies = RULE_FREQUENCIES;
  readonly statuses = BREAK_STATUSES;
  readonly levelName = levelName;
  readonly scopeLabel = runScope;
  readonly maxDate = today();
  readonly form: FormGroup;
  readonly check: FormCheck;

  values: RuleValue[] = [];
  /** What the results show: set by Retrieve; the rule and status filters change it at once */
  query: DqQuery | null = null;
  summary: DataQualitySummary | null = null;
  trend: DataQualityTrendPoint[] = [];
  loading = false;
  loadError: string | null = null;
  /** The account drilled into; null shows the account list */
  account: BreakAccount | null = null;
  starting = false;

  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private dataQualityService: DataQualityService, private ruleService: DataQualityRuleService,
              @Inject(LOCALE_ID) private locale: string) {
    const yesterday = today();
    yesterday.setDate(yesterday.getDate() - 1);
    this.form = formBuilder.group({
      frequency: new UntypedFormControl('DAILY', [Validators.required]),
      date: new UntypedFormControl(yesterday, [Validators.required, FormValidators.notFuture]),
      ruleId: new UntypedFormControl(null),
      status: new UntypedFormControl('OPEN')
    });
    this.check = new FormCheck(this.form);
  }

  ngOnInit(): void {
    this.subscriptions.add(this.ruleService.findValues().subscribe({next: v => this.values = v ?? [], error: () => undefined}));
    // the rule and status filters apply to what is shown at once; frequency and date wait for Retrieve
    this.subscriptions.add(this.form.get('ruleId')!.valueChanges.subscribe(() => this.applyFilters()));
    this.subscriptions.add(this.form.get('status')!.valueChanges.subscribe(() => this.applyFilters()));
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get frequency(): RuleFrequency {
    return this.form.get('frequency')!.value;
  }

  /** The picked date as the API takes it */
  get dateText(): string {
    const date: Date | null = this.form.get('date')!.value;
    return date ? formatDate(date, 'yyyy-MM-dd', this.locale) : '';
  }

  /** e.g. "Checks October 2026" under the date for Monthly */
  get periodNote(): string {
    const date: Date | null = this.form.get('date')!.value;
    return this.frequency === 'MONTHLY' && date ? `The month of ${formatDate(date, 'MMMM yyyy', this.locale)}` : '';
  }

  /** What the results are for, e.g. "Daily · 10/30/2026" or "Monthly · October 2026" */
  get shownLabel(): string {
    if (!this.query) {
      return '';
    }
    const day = parseDay(this.query.date);
    return `${frequencyName(this.query.frequency)} · ${this.query.frequency === 'MONTHLY'
      ? formatDate(day, 'MMMM yyyy', this.locale) : formatDate(day, 'MM/dd/yyyy', this.locale)}`;
  }

  // --- retrieve ---

  onSubmit(): void {
    if (!this.check.submit()) {
      return;
    }
    this.retrieve();
  }

  private retrieve(): void {
    const v = this.form.value;
    this.account = null;
    this.query = {frequency: v.frequency, date: this.dateText, ruleId: v.ruleId ?? null, status: v.status || null};
    this.loadSummary();
  }

  /** The tiles, the per-rule card and the trend; the lists load themselves from the query */
  loadSummary(): void {
    if (!this.query) {
      return;
    }
    const {frequency, date} = this.query;
    this.request?.unsubscribe();
    this.loading = true;
    this.request = forkJoin({
      summary: this.dataQualityService.findSummary(frequency, date),
      trend: this.dataQualityService.findTrend(frequency, date, TREND_POINTS)
    }).pipe(finalize(() => this.loading = false)).subscribe({
      next: ({summary, trend}) => {
        this.summary = summary;
        this.trend = trend ?? [];
        this.loadError = null;
        // a rule picked for another frequency isn't in this summary
        const ruleId = this.form.get('ruleId')!.value;
        if (ruleId && !summary.rules.some(r => r.ruleId === ruleId)) {
          this.form.get('ruleId')!.setValue(null);
        }
      },
      error: error => this.loadError = apiErrorMessage(error)
    });
  }

  /** Runs from a field's valueChanges, before the form's own value has caught up: read the fields themselves */
  private applyFilters(): void {
    if (!this.query) {
      return;
    }
    this.query = {...this.query, ruleId: this.form.get('ruleId')!.value ?? null, status: this.form.get('status')!.value || null};
  }

  /**
   * The workspace's Rules section asks for a rule's breaks: filter by it, switching to the rule's frequency (keeping
   * the date) when another one is shown.
   */
  showRule(ruleId: number, frequency: RuleFrequency): void {
    if (this.query && this.query.frequency === frequency) {
      this.form.get('ruleId')!.setValue(ruleId);
      this.loadSummary();
      return;
    }
    this.form.patchValue({frequency, ruleId});
    this.retrieve();
  }

  /** The rule card's rows filter the lists; picking the shown rule again clears it */
  pickRule(rule: RuleSummary): void {
    const control = this.form.get('ruleId')!;
    control.setValue(control.value === rule.ruleId ? null : rule.ruleId);
  }

  /** A trend column shows that date */
  pickDate(point: DataQualityTrendPoint): void {
    this.form.patchValue({date: parseDay(point.date)});
    this.retrieve();
  }

  // --- runs ---

  /**
   * On opening: the latest finished check of the frequency, if any, else yesterday. The runs card can report while
   * this screen is being drawn (a cached or synchronous answer), so the change waits for the next microtask.
   */
  onRunsLoaded(runs: DataQualityRun[]): void {
    Promise.resolve().then(() => {
      if (this.query) {
        return;
      }
      const latest = runs.find(r => r.status === 'DONE' && r.frequency === this.frequency);
      if (latest) {
        this.form.patchValue({date: parseDay(latest.asOfDate)});
      }
      this.retrieve();
    });
  }

  /** A run's date in the runs card: show it */
  onShowRun(run: DataQualityRun): void {
    this.form.patchValue({frequency: run.frequency, date: parseDay(run.asOfDate)});
    this.retrieve();
  }

  /** A run ended: if it checked what is shown, show its breaks */
  onRunFinished(run: DataQualityRun): void {
    if (!this.query || run.frequency !== this.query.frequency) {
      return;
    }
    const shownPeriod = run.frequency === 'MONTHLY' ? this.query.date.slice(0, 7) : this.query.date;
    const runPeriod = run.frequency === 'MONTHLY' ? run.asOfDate.slice(0, 7) : run.asOfDate;
    if (shownPeriod === runPeriod) {
      this.refreshAll();
    }
  }

  /** Checks the picked date (or month) with every active rule of the frequency */
  runCheck(): void {
    if (!this.check.submit() || this.starting) {
      return;
    }
    this.starting = true;
    this.dataQualityService.startRun(this.frequency, this.dateText)
      .pipe(finalize(() => this.starting = false))
      .subscribe({
        next: run => {
          this.runsCard?.add(run);
          // show the date being checked, so its breaks appear when the run ends
          if (!this.query || this.query.frequency !== run.frequency || this.query.date !== this.dateText) {
            this.retrieve();
          }
        },
        // the page alert shows the API's message, e.g. a run for that date is already active
        error: () => undefined
      });
  }

  // --- drill-down ---

  openAccount(account: BreakAccount): void {
    this.account = account;
  }

  backToAccounts(): void {
    this.account = null;
    this.accountList?.load();
  }

  /** Breaks were approved or reopened: the counts above and in the account list changed */
  onBreaksChanged(): void {
    this.loadSummary();
  }

  private refreshAll(): void {
    this.loadSummary();
    this.accountList?.load();
    this.breakList?.load();
  }

  // --- tiles and charts ---

  get ruleRows(): RuleSummary[] {
    return this.summary?.rules ?? [];
  }

  /** The longest bar: a rule's breaks of every status */
  get ruleMax(): number {
    return Math.max(1, ...this.ruleRows.map(r => r.open + r.approved + r.cleared));
  }

  barWidth(count: number, max: number): number {
    return max ? 100 * count / max : 0;
  }

  get trendMax(): number {
    return Math.max(1, ...this.trend.map(p => p.open + p.approved + p.cleared));
  }

  trendLabel(point: DataQualityTrendPoint): string {
    const day = parseDay(point.date);
    return this.query?.frequency === 'MONTHLY' ? formatDate(day, 'MMM yyyy', this.locale) : formatDate(day, 'MM/dd', this.locale);
  }

  trendTitle(point: DataQualityTrendPoint): string {
    return `${this.trendLabel(point)}: ${point.open} open, ${point.approved} approved, ${point.cleared} cleared`;
  }

  isShownDate(point: DataQualityTrendPoint): boolean {
    if (!this.query) {
      return false;
    }
    return this.query.frequency === 'MONTHLY' ? point.date.slice(0, 7) === this.query.date.slice(0, 7) : point.date === this.query.date;
  }

  get lastRun(): DataQualityRun | null {
    return this.summary?.lastRun ?? null;
  }

  statusText(status: BreakStatus | null): string {
    return BREAK_STATUSES.find(s => s.code === status)?.name.toLowerCase() ?? '';
  }

  trackRule(index: number, rule: RuleSummary): number {
    return rule.ruleId;
  }

  trackPoint(index: number, point: DataQualityTrendPoint): string {
    return point.date;
  }
}
