/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, OnDestroy, OnInit, Output} from '@angular/core';
import {EMPTY, Observable, Subscription, timer} from 'rxjs';
import {catchError, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {DataQualityRun, frequencyName, isActiveRun, runScope} from '../../../data/data-quality';
import {DataQualityService} from '../../../services/data-quality.service';

export const DQ_POLL_MS = 2000;
export const DQ_RECENT_RUNS = 8;

/**
 * The latest data quality runs: a progress bar while one runs, the error of a failed one, Cancel and Retry. The list
 * refreshes every {@link DQ_POLL_MS} only while a run is queued or running; a run started elsewhere shows on Refresh.
 * Runs carry on when the tab closes. finished fires when a run this card watched ends, so the dashboard can reload.
 */
@Component({
  selector: 'app-dq-runs',
  templateUrl: './dq-runs.component.html',
  styleUrls: ['./dq-runs.component.css'],
  standalone: false
})
export class DqRunsComponent implements OnInit, OnDestroy {
  /** A run that was queued or running here has ended (done, failed or cancelled) */
  @Output() finished = new EventEmitter<DataQualityRun>();
  /** The first list, so the dashboard can start on the latest checked date */
  @Output() loadedRuns = new EventEmitter<DataQualityRun[]>();
  /** A run's date was clicked: show that date */
  @Output() show = new EventEmitter<DataQualityRun>();

  readonly busyRuns = new Set<number>();
  readonly frequencyName = frequencyName;
  readonly scopeLabel = runScope;
  runs: DataQualityRun[] = [];
  loaded = false;
  refreshing = false;
  refreshError: string | null = null;
  actionError: string | null = null;

  private load?: Subscription;
  private poll: Subscription | null = null;

  constructor(private dataQualityService: DataQualityService) {
  }

  ngOnInit(): void {
    this.refresh(true);
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.stopPolling();
  }

  get anyActive(): boolean {
    return this.runs.some(isActiveRun);
  }

  isActive(run: DataQualityRun): boolean {
    return isActiveRun(run);
  }

  percent(run: DataQualityRun): number {
    return run.rulesTotal ? Math.round(100 * run.rulesDone / run.rulesTotal) : 0;
  }

  /** e.g. "10/30/2026" for a daily run, "October 2026" for a monthly one */
  periodLabel(run: DataQualityRun): string {
    if (run.frequency === 'MONTHLY') {
      const [y, m] = run.periodStart.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
    }
    const [y, m, d] = run.asOfDate.split('-');
    return `${m}/${d}/${y}`;
  }

  /** Called by the dashboard after it started a run */
  add(run: DataQualityRun): void {
    this.runs = [run, ...this.runs.filter(r => r.runId !== run.runId)].slice(0, DQ_RECENT_RUNS);
    this.updatePolling();
  }

  cancel(run: DataQualityRun): void {
    this.act(run, this.dataQualityService.cancelRun(run.runId));
  }

  retry(run: DataQualityRun): void {
    this.act(run, this.dataQualityService.retryRun(run.runId));
  }

  refresh(first = false): void {
    this.load?.unsubscribe();
    this.refreshing = true;
    this.load = this.dataQualityService.recentRuns(DQ_RECENT_RUNS).pipe(finalize(() => this.refreshing = false)).subscribe({
      next: runs => {
        this.showRuns(runs ?? []);
        if (first) {
          this.loadedRuns.emit(this.runs);
        }
      },
      error: error => {
        this.loaded = true;
        this.refreshError = apiErrorMessage(error);
        if (first) {
          this.loadedRuns.emit([]);
        }
      }
    });
  }

  trackRun(index: number, run: DataQualityRun): number {
    return run.runId;
  }

  private act(run: DataQualityRun, call: Observable<DataQualityRun>): void {
    this.busyRuns.add(run.runId);
    this.actionError = null;
    call.pipe(finalize(() => this.busyRuns.delete(run.runId))).subscribe({
      next: updated => this.add(updated),
      error: error => {
        this.actionError = apiErrorMessage(error);
        this.refresh();
      }
    });
  }

  private showRuns(runs: DataQualityRun[]): void {
    const wasActive = new Set(this.runs.filter(isActiveRun).map(r => r.runId));
    this.runs = runs;
    this.loaded = true;
    this.refreshError = null;
    for (const run of runs) {
      if (wasActive.has(run.runId) && !isActiveRun(run)) {
        this.finished.emit(run);
      }
    }
    this.updatePolling();
  }

  private updatePolling(): void {
    if (this.anyActive && !this.poll) {
      this.poll = timer(DQ_POLL_MS, DQ_POLL_MS).pipe(
        // a failed refresh is shown and the polling carries on: the backend may be restarting
        switchMap(() => this.dataQualityService.recentRuns(DQ_RECENT_RUNS).pipe(catchError(error => {
          this.refreshError = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(runs => this.showRuns(runs ?? []));
    } else if (!this.anyActive) {
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
