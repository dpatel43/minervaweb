/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {CalculationGroupRequest, CalculationPeriod, MAX_GROUP_ACCOUNTS} from "../../data/calculation-request";
import {CalculationJob, CalculationJobStatus, isActive} from "../../data/calculation-job";
import {CalculationGroup, groupJobCount, isGroupActive, SkippedAccount} from "../../data/calculation-group";
import {CalculationService} from "../../services/calculation.service";
import {AbstractControl, UntypedFormControl, UntypedFormGroup, ValidationErrors, Validators} from "@angular/forms";
import {FormCheck, FormValidators, today} from "../../../common/form-validation/form-validation";
import {catchError, finalize, map, switchMap} from "rxjs/operators";
import {EMPTY, forkJoin, Observable, of, Subscription, timer} from "rxjs";
import {apiErrorMessage} from "../../../../../services/api-error";
import {CacheResult} from "../../../../../models/cache-result";

/** How often the runs are refreshed while any job is waiting, queued or running */
export const POLL_MS = 2000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** What a run calculates: Daily, Monthly, or Daily and then Monthly (each account's Monthly waits for its Daily) */
type RunChoice = 'DAY' | 'MONTH' | 'DAY_MONTH';

/** What a run is for: chosen accounts, or every account of one profile (that profile only) */
export type RunFor = 'ACCOUNTS' | 'PROFILE';

/** The statuses an expanded group's jobs can be narrowed to; null is all of them */
export const JOB_FILTERS: { value: CalculationJobStatus, label: string }[] = [
  {value: null, label: 'All'}, {value: 'FAILED', label: 'Failed'}, {value: 'RUNNING', label: 'Running'},
  {value: 'WAITING', label: 'Waiting'}, {value: 'CANCELLED', label: 'Cancelled'}
];

/** An expanded group: the status its jobs are narrowed to and how many pages of them are shown */
interface GroupView {
  status: CalculationJobStatus;
  pages: number;
}

/** A row of Recent runs: a multi-account run, or a job of a single-account one */
export type RunRow = { kind: 'group', group: CalculationGroup, createdAt: string }
  | { kind: 'job', job: CalculationJob, createdAt: string };

/** The order the counts of a group are written in */
const STATUS_ORDER: [CalculationJobStatus, string][] = [
  ['DONE', 'done'], ['RUNNING', 'running'], ['QUEUED', 'queued'], ['WAITING', 'waiting'],
  ['FAILED', 'failed'], ['CANCELLED', 'cancelled']
];

/** Picks at least one account and at most MAX_GROUP_ACCOUNTS */
function accountCount(control: AbstractControl): ValidationErrors | null {
  const accounts: unknown[] = control.value ?? [];
  if (!accounts.length) {
    return {noAccounts: true};
  }
  return accounts.length > MAX_GROUP_ACCOUNTS ? {tooManyAccounts: true} : null;
}

/**
 * Submits Processor runs for chosen accounts, or for every account of one profile, and follows them. A profile's run
 * calculates that profile only, and its jobs are created in the background, so its row shows how far that got
 * before it shows the jobs' counts; an expanded group shows its jobs a page at a time, narrowed to a status if wanted. Each run is a group on the backend: every
 * account gets its own jobs, calculated a calendar month at a time; with Daily + Monthly an account's Monthly job
 * waits for its Daily job, and a fund of funds or blend waits for its members' or Indexes' Daily jobs. Recent runs
 * shows a group as one row with its counts, its jobs below it when expanded, and single-account jobs of older runs
 * or of scripts as before. Everything is refreshed every {@link POLL_MS} while anything is active. Leaving the page
 * doesn't stop a run.
 */
@Component({
  selector: 'app-processor',
  templateUrl: './processor.component.html',
  styleUrls: ['./processor.component.scss'],
  standalone: false
})
export class ProcessorComponent implements OnInit, OnDestroy {

  readonly runChoices: { value: RunChoice, label: string }[] = [
    {value: 'DAY', label: 'Daily'},
    {value: 'MONTH', label: 'Monthly'},
    {value: 'DAY_MONTH', label: 'Daily + Monthly'}
  ];
  readonly maxAccounts = MAX_GROUP_ACCOUNTS;
  readonly jobFilters = JOB_FILTERS;

  userForm = new UntypedFormGroup({
    runFor: new UntypedFormControl('ACCOUNTS'),
    /** Only when running for a profile */
    profile: new UntypedFormControl(null),
    /** The search box: a pick is moved into accounts and the box cleared */
    accountPick: new UntypedFormControl(null),
    accounts: new UntypedFormControl([], accountCount),
    run: new UntypedFormControl('DAY', Validators.required),
    range: new UntypedFormGroup({
      start: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
      end: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture])
    }, {validators: FormValidators.dateOrder()})
  });

  /** The input form's error messages */
  readonly check = new FormCheck(this.userForm, [
    ['noAccounts', 'Pick at least one account'],
    ['tooManyAccounts', `At most ${MAX_GROUP_ACCOUNTS} accounts`],
    ['noProfile', 'Pick a profile']
  ]);
  /** The latest date the pickers offer */
  readonly maxDate = today();

  /** While the submit call is out */
  submitting = false;
  /** Why the last submit, cancel or retry was refused */
  actionError: string = null;
  /** The accounts the last run left out, because they already had a run */
  skipped: SkippedAccount[] = [];
  /** A pick that wasn't added because the list is full */
  pickRefused: string = null;

  groups: CalculationGroup[] = [];
  /** Jobs of single-account runs */
  jobs: CalculationJob[] = [];
  /** The expanded groups and their jobs, loaded when expanded and refreshed with the list */
  readonly groupJobs = new Map<number, CalculationJob[]>();
  /** The expanded groups' filter and pages shown */
  readonly groupViews = new Map<number, GroupView>();
  /** Expanded groups whose jobs are being read after opening, filtering or Show more */
  readonly groupLoading = new Set<number>();
  rows: RunRow[] = [];
  loaded = false;
  /** Why the runs couldn't be refreshed; cleared by the next refresh that works */
  refreshError: string = null;
  /** The run submitted last, highlighted in the table */
  latestGroupId: number = null;
  latestJobId: number = null;
  /** Jobs and groups with a cancel or retry call out, so their button can't be pressed twice */
  readonly busyJobs = new Set<number>();
  readonly busyGroups = new Set<number>();
  /** While a load of the runs (first load or Refresh) is out */
  refreshing = false;
  /** Clock for the running jobs' durations, moved on by every refresh */
  now = Date.now();

  private poll: Subscription;
  private load: Subscription;
  private picks: Subscription;
  private runFor: Subscription;

  constructor(private calculationService: CalculationService) {
  }

  ngOnInit(): void {
    this.picks = this.userForm.get('accountPick').valueChanges.subscribe(value => this.onPick(value));
    this.runFor = this.userForm.get('runFor').valueChanges.subscribe((runFor: RunFor) => this.onRunFor(runFor));
    this.onRunFor('ACCOUNTS');
    this.refresh();
  }

  ngOnDestroy(): void {
    this.stopPolling();
    this.load?.unsubscribe();
    this.picks?.unsubscribe();
    this.runFor?.unsubscribe();
  }

  get runningFor(): RunFor {
    return this.userForm.get('runFor').value;
  }

  /** Only the chosen kind is checked and sent: switching clears what was picked for the other */
  private onRunFor(runFor: RunFor) {
    const accounts = this.userForm.get('accounts');
    const profile = this.userForm.get('profile');
    this.pickRefused = null;
    if (runFor === 'PROFILE') {
      accounts.setValidators(null);
      accounts.setValue([]);
      profile.setValidators(control => control.value?.id == null ? {noProfile: true} : null);
    } else {
      profile.setValidators(null);
      profile.setValue(null);
      accounts.setValidators(accountCount);
    }
    accounts.markAsUntouched();
    profile.markAsUntouched();
    accounts.updateValueAndValidity();
    profile.updateValueAndValidity();
  }

  /** What a profile run will do; a Default profile is tagged so by the picker's lookup */
  get profileNote(): string {
    const profile: CacheResult<number> = this.userForm.value.profile;
    if (profile?.id != null && profile.tag === 'Default') {
      return 'Runs every account in the profile, for this profile only: it saves their security returns, which '
        + 'their classification profiles are built from.';
    }
    const daily = this.userForm.value.run !== 'MONTH';
    return 'Runs every account in the profile, for this profile only.'
      + (daily ? ' A classification profile\'s Daily run needs the accounts\' default-profile Daily returns for these dates.' : '');
  }

  get accounts(): CacheResult<number>[] {
    return this.userForm.get('accounts').value ?? [];
  }

  /** Moves a picked account into the list, once, and clears the search box for the next one */
  private onPick(value: unknown) {
    if (!value || typeof value !== 'object' || (value as CacheResult<number>).id == null) {
      return;
    }
    const picked = value as CacheResult<number>;
    this.pickRefused = null;
    if (!this.accounts.some(a => a.id === picked.id)) {
      if (this.accounts.length >= MAX_GROUP_ACCOUNTS) {
        this.pickRefused = `${picked.displayValue} wasn't added: a run can have at most ${MAX_GROUP_ACCOUNTS} accounts.`;
      } else {
        this.setAccounts([...this.accounts, picked]);
      }
    }
    // after the autocomplete has finished writing the pick into the box
    queueMicrotask(() => this.userForm.get('accountPick').setValue(null, {emitEvent: false}));
  }

  removeAccount(account: CacheResult<number>) {
    this.setAccounts(this.accounts.filter(a => a.id !== account.id));
  }

  clearAccounts() {
    this.setAccounts([]);
  }

  private setAccounts(accounts: CacheResult<number>[]) {
    const control = this.userForm.get('accounts');
    control.setValue(accounts);
    control.markAsTouched();
    this.pickRefused = null;
  }

  trackAccount(index: number, account: CacheResult<number>): number {
    return account.id;
  }

  onSubmit() {
    if (this.submitting || !this.check.submit()) {
      return;
    }
    const run: RunChoice = this.userForm.value.run;
    const request = new CalculationGroupRequest();
    if (this.runningFor === 'PROFILE') {
      request.profileId = this.userForm.value.profile.id;
    } else {
      request.accountIds = this.accounts.map(a => a.id);
    }
    request.periods = run === 'DAY_MONTH' ? ['DAY', 'MONTH'] : [run];
    request.startDate = this.userForm.value.range.start;
    request.endDate = this.userForm.value.range.end;

    this.submitting = true;
    this.actionError = null;
    this.skipped = [];
    this.calculationService.submitGroup(request)
      .pipe(finalize(() => this.submitting = false))
      .subscribe({
        next: group => {
          this.latestGroupId = group.groupId;
          this.latestJobId = null;
          this.skipped = group.skipped ?? [];
          if (group.profileId == null) {
            // a profile's jobs are still being created: its row shows how far that is
            this.groupJobs.set(group.groupId, group.jobs ?? []);
            this.groupViews.set(group.groupId, {status: null, pages: 1});
          }
          this.groups = [{...group, jobs: undefined, skipped: undefined},
            ...this.groups.filter(g => g.groupId !== group.groupId)];
          this.buildRows();
          this.updatePolling();
        },
        error: error => this.actionError = apiErrorMessage(error)
      });
  }

  cancel(job: CalculationJob) {
    this.act(job, this.calculationService.cancel(job.jobId));
  }

  retry(job: CalculationJob) {
    this.latestJobId = job.jobId;
    this.act(job, this.calculationService.retry(job.jobId));
  }

  cancelGroup(group: CalculationGroup) {
    this.busyGroups.add(group.groupId);
    this.actionError = null;
    this.calculationService.cancelGroup(group.groupId)
      .pipe(finalize(() => this.busyGroups.delete(group.groupId)))
      .subscribe({
        next: updated => {
          this.groups = this.groups.map(g => g.groupId === updated.groupId ? {...updated, jobs: undefined} : g);
          this.buildRows();
          // the expanded jobs are read again, a page at a time, with any filter
          this.refresh();
        },
        error: error => {
          this.actionError = apiErrorMessage(error);
          this.refresh();
        }
      });
  }

  isExpanded(group: CalculationGroup): boolean {
    return this.groupJobs.has(group.groupId);
  }

  /** Shows or hides a group's jobs; the first page of them is read when it opens */
  toggle(group: CalculationGroup) {
    if (this.isExpanded(group)) {
      this.groupJobs.delete(group.groupId);
      this.groupViews.delete(group.groupId);
      return;
    }
    this.openGroup(group.groupId, null);
  }

  /** Narrows an expanded group's jobs to one status, or all with null, from the first page */
  filterGroup(group: CalculationGroup, status: CalculationJobStatus) {
    this.openGroup(group.groupId, status);
  }

  private openGroup(groupId: number, status: CalculationJobStatus) {
    this.groupJobs.set(groupId, []);
    this.groupViews.set(groupId, {status, pages: 1});
    this.readJobs(groupId, this.readGroup(groupId));
  }

  /** Adds the next page of an expanded group's jobs */
  showMore(group: CalculationGroup) {
    const view = this.groupViews.get(group.groupId);
    const shown = this.groupJobs.get(group.groupId);
    this.readJobs(group.groupId, this.calculationService.group(group.groupId, view.status, view.pages).pipe(
      map(page => {
        view.pages++;
        return {...page, jobs: [...shown, ...(page.jobs ?? []).filter(j => !shown.some(s => s.jobId === j.jobId))]};
      })));
  }

  private readJobs(groupId: number, read: Observable<CalculationGroup>) {
    this.groupLoading.add(groupId);
    read.pipe(finalize(() => this.groupLoading.delete(groupId))).subscribe({
      next: loaded => this.showGroup(loaded),
      error: error => this.refreshError = apiErrorMessage(error)
    });
  }

  /** An expanded group with the pages of its jobs shown so far, of its filter's status */
  private readGroup(groupId: number): Observable<CalculationGroup> {
    const view = this.groupViews.get(groupId) ?? {status: null, pages: 1};
    const pages = Array.from({length: view.pages}, (_, page) => this.calculationService.group(groupId, view.status, page));
    return forkJoin(pages).pipe(map(read => ({...read[read.length - 1], jobs: ([] as CalculationJob[]).concat(...read.map(page => page.jobs ?? []))})));
  }

  /** The status an expanded group's jobs are narrowed to, null for all */
  groupFilter(group: CalculationGroup): CalculationJobStatus {
    return this.groupViews.get(group.groupId)?.status ?? null;
  }

  isGroupLoading(group: CalculationGroup): boolean {
    return this.groupLoading.has(group.groupId);
  }

  /** How many jobs the expanded group has of its filter's status */
  groupFilteredCount(group: CalculationGroup): number {
    const status = this.groupFilter(group);
    return status ? group.statusCounts?.[status] ?? 0 : groupJobCount(group);
  }

  hasMoreJobs(group: CalculationGroup): boolean {
    return (this.groupJobs.get(group.groupId)?.length ?? 0) < this.groupFilteredCount(group);
  }

  isActive(job: CalculationJob): boolean {
    return isActive(job);
  }

  isGroupActive(group: CalculationGroup): boolean {
    return isGroupActive(group);
  }

  get anyActive(): boolean {
    return this.jobs.some(isActive) || this.groups.some(isGroupActive)
      || [...this.groupJobs.values()].some(jobs => jobs.some(isActive));
  }

  periodLabel(job: CalculationJob): string {
    return job.period === 'DAY' ? 'Daily' : job.period === 'MONTH' ? 'Monthly' : job.period;
  }

  groupPeriodLabel(group: CalculationGroup): string {
    return group.periods.map(p => p === 'DAY' ? 'Daily' : p === 'MONTH' ? 'Monthly' : p).join(' + ');
  }

  /** "4 accounts", "1 account · 1 skipped", "Profile: Country · 12,345 accounts" */
  groupAccountsLabel(group: CalculationGroup): string {
    if (group.profileId != null) {
      const count = group.accountsRequested;
      return `Profile: ${group.profileName ?? group.profileId} · ${count.toLocaleString('en-US')} account${count === 1 ? '' : 's'}`;
    }
    const run = group.accountsRequested - group.accountsSkipped;
    return `${run} account${run === 1 ? '' : 's'}` + (group.accountsSkipped ? ` · ${group.accountsSkipped} skipped` : '');
  }

  /** "Creating jobs 3,000 of 12,345 accounts" */
  creatingLabel(group: CalculationGroup): string {
    return `Creating jobs ${(group.accountsDone ?? 0).toLocaleString('en-US')} of ${group.accountsRequested.toLocaleString('en-US')} accounts`;
  }

  /** Share of a profile's accounts the job creation went through, 0-100 */
  creatingPercent(group: CalculationGroup): number {
    return group.accountsRequested ? Math.round(100 * (group.accountsDone ?? 0) / group.accountsRequested) : 0;
  }

  /** "12 skipped, latest: S&P 500 already has a Daily run running (…)." for a profile's run, which keeps only these */
  skippedNoteLabel(group: CalculationGroup): string {
    if (group.profileId == null || !group.accountsSkipped) {
      return null;
    }
    const count = `${group.accountsSkipped.toLocaleString('en-US')} skipped`;
    return group.skippedNote ? `${count}, latest: ${group.skippedNote}` : count;
  }

  /** "5 done · 1 running · 2 waiting" */
  groupCountsLabel(group: CalculationGroup): string {
    const counts = group.statusCounts ?? {};
    return STATUS_ORDER.filter(([status]) => counts[status]).map(([status, label]) => `${counts[status]} ${label}`).join(' · ');
  }

  /** Share of the group's jobs that finished, 0-100 */
  groupPercent(group: CalculationGroup): number {
    const total = groupJobCount(group);
    const counts = group.statusCounts ?? {};
    const finished = (counts.DONE ?? 0) + (counts.FAILED ?? 0) + (counts.CANCELLED ?? 0);
    return total ? Math.round(100 * finished / total) : 0;
  }

  groupHasProblems(group: CalculationGroup): boolean {
    return !!(group.statusCounts?.FAILED || group.statusCounts?.CANCELLED);
  }

  /** "Waits for job 100146" */
  waitsLabel(job: CalculationJob): string {
    const ids = job.waitsForJobIds ?? [];
    return ids.length ? `Waits for job${ids.length === 1 ? '' : 's'} ${ids.join(', ')}` : 'Waits for other jobs';
  }

  /** Share of the job's months finished, 0-100 */
  percent(job: CalculationJob): number {
    return job.chunksTotal ? Math.round(100 * job.chunksDone / job.chunksTotal) : 0;
  }

  /** "Mar 2026": the month being calculated, from a yyyy-MM-dd date */
  monthLabel(date: string): string {
    const [year, month] = date.split('-');
    return `${MONTHS[Number(month) - 1]} ${year}`;
  }

  /** How long the job ran, or has been running: "45s", "3m 12s", "1h 05m" */
  duration(job: CalculationJob): string {
    if (!job.startedAt) {
      return '';
    }
    const end = job.finishedAt ? Date.parse(job.finishedAt) : (job.status === 'RUNNING' ? this.now : Date.parse(job.updatedAt));
    const seconds = Math.max(0, Math.round((end - Date.parse(job.startedAt)) / 1000));
    if (seconds < 60) {
      return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
    }
    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
  }

  trackRow(index: number, row: RunRow): string {
    return row.kind === 'group' ? `g${row.group.groupId}` : `j${row.job.jobId}`;
  }

  trackJob(index: number, job: CalculationJob): number {
    return job.jobId;
  }

  private act(job: CalculationJob, call: ReturnType<CalculationService['cancel']>) {
    this.busyJobs.add(job.jobId);
    this.actionError = null;
    call.pipe(finalize(() => this.busyJobs.delete(job.jobId)))
      .subscribe({
        next: updated => {
          if (updated.groupId != null) {
            // a group's counts and its other jobs (cancelled or released with it) change too
            this.refresh();
          } else {
            this.jobs = [updated, ...this.jobs.filter(j => j.jobId !== updated.jobId)]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            this.buildRows();
            this.updatePolling();
          }
        },
        error: error => {
          this.actionError = apiErrorMessage(error);
          this.refresh();
        }
      });
  }

  /** Loads the runs again, e.g. to pick up a run started elsewhere; polling then follows anything active */
  refresh() {
    this.load?.unsubscribe();
    this.refreshing = true;
    this.load = this.readAll().pipe(finalize(() => this.refreshing = false)).subscribe({
      next: loaded => this.show(loaded),
      error: error => {
        this.loaded = true;
        this.refreshError = apiErrorMessage(error);
      }
    });
  }

  /** The recent groups, single-account jobs and the expanded groups' jobs, in one go */
  private readAll(): Observable<{ groups: CalculationGroup[], jobs: CalculationJob[], expanded: CalculationGroup[] }> {
    const expanded = [...this.groupJobs.keys()].map(id => this.readGroup(id));
    return forkJoin({
      groups: this.calculationService.recentGroups(),
      jobs: this.calculationService.recentJobs(20, true),
      expanded: expanded.length ? forkJoin(expanded) : of([] as CalculationGroup[])
    });
  }

  private show(loaded: { groups: CalculationGroup[], jobs: CalculationJob[], expanded: CalculationGroup[] }) {
    this.groups = loaded.groups;
    this.jobs = loaded.jobs;
    // a group opened, filtered or extended meanwhile has a newer read of its own out
    loaded.expanded.filter(group => !this.groupLoading.has(group.groupId)).forEach(group => this.showGroup(group));
    this.loaded = true;
    this.refreshError = null;
    this.now = Date.now();
    this.buildRows();
    this.updatePolling();
  }

  /** Puts an expanded group's jobs in, and its counts, which may be newer than the list's */
  private showGroup(group: CalculationGroup) {
    if (this.groupJobs.has(group.groupId)) {
      this.groupJobs.set(group.groupId, group.jobs ?? []);
    }
    this.groups = this.groups.map(g => g.groupId === group.groupId ? {...group, jobs: undefined} : g);
    this.buildRows();
    this.updatePolling();
  }

  private buildRows() {
    const rows: RunRow[] = [
      ...this.groups.map(group => ({kind: 'group', group, createdAt: group.createdAt}) as RunRow),
      ...this.jobs.map(job => ({kind: 'job', job, createdAt: job.createdAt}) as RunRow)
    ];
    this.rows = rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private updatePolling() {
    if (this.anyActive && !this.poll) {
      this.poll = timer(POLL_MS, POLL_MS).pipe(
        // A failed refresh is shown and the polling carries on: the backend may be restarting
        switchMap(() => this.readAll().pipe(catchError(error => {
          this.refreshError = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(loaded => this.show(loaded));
    } else if (!this.anyActive) {
      this.stopPolling();
    }
  }

  private stopPolling() {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
