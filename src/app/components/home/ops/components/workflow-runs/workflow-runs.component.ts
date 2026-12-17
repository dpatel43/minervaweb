/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {EMPTY, Subscription, timer} from 'rxjs';
import {catchError, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ALL_WORKFLOWS, duration, isActiveRun, PMA_WORKFLOW, RUN_STATUS_LABELS, statusBadge, WorkflowRun, WorkflowSummary} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';

export const RUNS_POLL_MS = 5000;

/**
 * The runs, newest first, with tiles on top: the run being worked on, the last week's outcomes and the next FTP poll.
 * Filter by status and dates; a run opens its detail in place. The page refreshes every {@link RUNS_POLL_MS} while a
 * run on it is queued or running. The runs are of the workflow type picked over the sections, or of every type.
 */
@Component({
  selector: 'app-workflow-runs',
  templateUrl: './workflow-runs.component.html',
  styleUrls: ['./workflow-runs.component.css'],
  standalone: false
})
export class WorkflowRunsComponent implements OnInit, OnChanges, OnDestroy {
  /** A type's code, ALL, or null for the API's default (every type) */
  @Input() workflowType: string | null = null;
  /** More than one type: say each run's type where it may differ */
  @Input() showTypes = false;

  readonly statusBadge = statusBadge;
  readonly statusLabels = RUN_STATUS_LABELS;
  readonly duration = duration;
  readonly pageSizeOptions = [20, 50, 100];
  readonly statusFilters: { value: string; label: string }[] = [
    {value: '', label: 'All'}, {value: 'RUNNING', label: 'Running'}, {value: 'WAITING', label: 'Waiting for jobs'},
    {value: 'QUEUED', label: 'Queued'}, {value: 'SUCCEEDED', label: 'Succeeded'}, {value: 'PARTIAL', label: 'Partial'},
    {value: 'FAILED', label: 'Failed'}, {value: 'CANCELLED', label: 'Cancelled'}
  ];

  summary: WorkflowSummary | null = null;
  runs: WorkflowRun[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 20;
  status = '';
  from = '';
  to = '';
  loading = false;
  loaded = false;
  error: string | null = null;
  /** The run whose detail shows instead of the list */
  openRunId: number | null = null;

  private load?: Subscription;
  private summaryLoad?: Subscription;
  private poll: Subscription | null = null;

  constructor(private workflowService: WorkflowService) {
  }

  ngOnInit(): void {
    this.refresh();
  }

  /** Another type picked: its runs, from the first page */
  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['workflowType'];
    if (change && !change.firstChange) {
      this.openRunId = null;
      this.pageIndex = 0;
      this.stopPolling();
      this.refresh();
    }
  }

  /** Every type's runs: each says its type */
  get allTypes(): boolean {
    return this.workflowType === ALL_WORKFLOWS || (this.workflowType === null && this.showTypes);
  }

  /** Runs that recalculate accounts can be in the list: show their account, blend and composite columns */
  get pmaColumns(): boolean {
    return this.workflowType === PMA_WORKFLOW || this.workflowType === ALL_WORKFLOWS || this.workflowType === null;
  }

  isPma(run: WorkflowRun): boolean {
    return (run.workflowType ?? PMA_WORKFLOW) === PMA_WORKFLOW;
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.summaryLoad?.unsubscribe();
    this.stopPolling();
  }

  get anyActive(): boolean {
    return this.runs.some(isActiveRun) || !!this.summary?.activeRun;
  }

  isActive(run: WorkflowRun): boolean {
    return isActiveRun(run);
  }

  open(runId: number): void {
    this.openRunId = runId;
  }

  /** Back from a run's detail: the list as it is now */
  closeRun(): void {
    this.openRunId = null;
    this.refresh();
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.refresh();
  }

  clearFilters(): void {
    this.status = '';
    this.from = '';
    this.to = '';
    this.applyFilters();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.summaryLoad?.unsubscribe();
    this.loading = true;
    this.summaryLoad = this.loadSummary();
    this.load = this.workflowService.runs(this.workflowType, this.status || null, this.from || null, this.to || null, this.pageIndex,
      this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => this.show(page.content ?? [], page.totalElements ?? 0),
        error: error => {
          this.loaded = true;
          this.error = apiErrorMessage(error);
        }
      });
  }

  /** e.g. "16 Dec 17:02" */
  time(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const date = new Date(iso);
    return date.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + ' '
      + date.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
  }

  progressLabel(run: WorkflowRun): string {
    if (run.status === 'QUEUED') {
      return 'Waiting for the run before it';
    }
    if (isActiveRun(run)) {
      return `Step ${Math.min(run.stepsDone + 1, run.stepsTotal)} of ${run.stepsTotal} · ${run.currentStepLabel}`;
    }
    if (run.status === 'FAILED') {
      return 'Stopped at ' + run.currentStepLabel;
    }
    return `${run.stepsDone} / ${run.stepsTotal}`;
  }

  percent(run: WorkflowRun): number {
    return run.stepsTotal ? Math.round(100 * run.stepsDone / run.stepsTotal) : 0;
  }

  trackRun(index: number, run: WorkflowRun): number {
    return run.runId;
  }

  private show(runs: WorkflowRun[], total: number): void {
    this.runs = runs;
    this.total = total;
    this.loaded = true;
    this.error = null;
    this.updatePolling();
  }

  /** The tiles; a failure leaves the last ones, since the list shows the error */
  private loadSummary(): Subscription {
    return this.workflowService.summary(this.workflowType).pipe(catchError(() => EMPTY)).subscribe(summary => this.summary = summary);
  }

  private updatePolling(): void {
    if (this.anyActive && !this.poll) {
      this.poll = timer(RUNS_POLL_MS, RUNS_POLL_MS).pipe(
        // the list is not refreshed under an open run: its detail polls by itself
        switchMap(() => this.openRunId ? EMPTY : this.workflowService.runs(this.workflowType, this.status || null, this.from || null, this.to || null,
          this.pageIndex, this.pageSize).pipe(catchError(error => {
          this.error = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(page => {
        this.show(page.content ?? [], page.totalElements ?? 0);
        this.summaryLoad?.unsubscribe();
        this.summaryLoad = this.loadSummary();
      });
    } else if (!this.anyActive) {
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
