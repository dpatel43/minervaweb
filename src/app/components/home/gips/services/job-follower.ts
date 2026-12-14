/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {EMPTY, Observable, Subscription, timer} from 'rxjs';
import {catchError, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../services/api-error';
import {GipsJob, isActive} from '../data/gips';
import {GipsService} from './gips.service';

/** How often the list is refreshed while a job is queued or running */
export const POLL_MS = 2000;

/**
 * A list of jobs that follows itself: it is refreshed every {@link POLL_MS} while one is queued or running. A job
 * carries on when the user leaves; the list picks it up again.
 */
export class JobFollower {
  jobs: GipsJob[] = [];
  loaded = false;
  /** Why the last start, cancel or retry was refused */
  actionError = '';
  /** Why the list couldn't be refreshed; cleared by the next refresh that works */
  refreshError = '';
  /** A job with a cancel or retry call out */
  busyJobId: number | null = null;

  private request?: Subscription;
  private poll?: Subscription;
  private action?: Subscription;

  /** find: the latest jobs, newest first; ended: called when a job ends, whichever way, since the months it finished are there */
  constructor(private gipsService: GipsService, private find: () => Observable<GipsJob[]>, private ended: () => void) {
  }

  get anyActive(): boolean {
    return this.jobs.some(isActive);
  }

  refresh(): void {
    this.request?.unsubscribe();
    this.request = this.find().subscribe({
      next: jobs => this.show(jobs),
      error: error => {
        this.loaded = true;
        this.refreshError = apiErrorMessage(error);
      }
    });
  }

  /** A job just started */
  add(job: GipsJob): void {
    this.show([job, ...this.jobs.filter(j => j.jobId !== job.jobId)]);
  }

  cancel(job: GipsJob): void {
    this.act(job, this.gipsService.cancelJob(job.jobId));
  }

  retry(job: GipsJob): void {
    this.act(job, this.gipsService.retryJob(job.jobId));
  }

  /** Forgets the jobs, e.g. when another composite is picked */
  reset(): void {
    this.stop();
    this.jobs = [];
    this.loaded = false;
    this.actionError = '';
    this.refreshError = '';
  }

  stop(): void {
    this.request?.unsubscribe();
    this.action?.unsubscribe();
    this.stopPolling();
  }

  private act(job: GipsJob, call: Observable<GipsJob>): void {
    this.busyJobId = job.jobId;
    this.actionError = '';
    this.action = call.pipe(finalize(() => this.busyJobId = null)).subscribe({
      next: updated => this.show(this.jobs.map(j => j.jobId === updated.jobId ? updated : j)),
      error: error => {
        this.actionError = apiErrorMessage(error);
        this.refresh();
      }
    });
  }

  private show(jobs: GipsJob[]): void {
    const active = this.jobs.filter(isActive).map(j => j.jobId);
    this.jobs = jobs ?? [];
    this.loaded = true;
    this.refreshError = '';
    if (this.anyActive && !this.poll) {
      this.poll = timer(POLL_MS, POLL_MS).pipe(
        // a failed refresh is shown and the polling carries on: the backend may be restarting
        switchMap(() => this.find().pipe(catchError(error => {
          this.refreshError = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(latest => this.show(latest));
    } else if (!this.anyActive) {
      this.stopPolling();
    }
    if (active.some(id => !this.jobs.some(j => j.jobId === id && isActive(j)))) {
      this.ended();
    }
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = undefined;
  }
}
