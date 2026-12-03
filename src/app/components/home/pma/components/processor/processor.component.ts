/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {CalculationPeriod, CalculationRequest} from "../../data/calculation-request";
import {CalculationJob, isActive} from "../../data/calculation-job";
import {CalculationService} from "../../services/calculation.service";
import {UntypedFormControl, UntypedFormGroup, Validators} from "@angular/forms";
import {FormCheck, FormValidators, today} from "../../../common/form-validation/form-validation";
import {catchError, finalize, switchMap} from "rxjs/operators";
import {EMPTY, Subscription, timer} from "rxjs";
import {apiErrorMessage} from "../../../../../services/api-error";

/** How often the job list is refreshed while a job is queued or running */
export const POLL_MS = 2000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Submits processor runs as jobs and follows them: the backend calculates a job a calendar month at a time, and
 * the Recent runs table is refreshed every {@link POLL_MS} while any job is queued or running. Leaving the page
 * or reloading it doesn't stop a job; the table picks it up again. Jobs submitted elsewhere (run.sh, another user)
 * show up on the next refresh, or at once with the Refresh button.
 */
@Component({
  selector: 'app-processor',
  templateUrl: './processor.component.html',
  styleUrls: ['./processor.component.scss'],
  standalone: false
})
export class ProcessorComponent implements OnInit, OnDestroy {

  /** The periods a run can calculate; Monthly reads the stored daily results, so run Daily first */
  readonly periods: { value: CalculationPeriod, label: string }[] = [
    {value: 'DAY', label: 'Daily'},
    {value: 'MONTH', label: 'Monthly'}
  ];
  readonly columns = ['jobId', 'account', 'period', 'range', 'status', 'createdAt', 'duration', 'actions'];

  userForm = new UntypedFormGroup({
    account: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
    period: new UntypedFormControl('DAY', Validators.required),
    range: new UntypedFormGroup({
      start: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
      end: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture])
    }, {validators: FormValidators.dateOrder()})
  });

  /** The input form's error messages */
  readonly check = new FormCheck(this.userForm);
  /** The latest date the pickers offer */
  readonly maxDate = today();

  /** While the submit call is out */
  submitting = false;
  /** Why the last submit, cancel or retry was refused */
  actionError: string = null;
  jobs: CalculationJob[] = [];
  loaded = false;
  /** Why the job list couldn't be refreshed; cleared by the next refresh that works */
  refreshError: string = null;
  /** The job submitted last, highlighted in the table */
  latestJobId: number = null;
  /** Jobs with a cancel or retry call out, so their button can't be pressed twice */
  readonly busyJobs = new Set<number>();
  /** While a load of the job list (first load or Refresh) is out */
  refreshing = false;
  /** Clock for the running jobs' durations, moved on by every refresh */
  now = Date.now();

  private poll: Subscription;
  private load: Subscription;

  constructor(private calculationService: CalculationService) {
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.stopPolling();
    this.load?.unsubscribe();
  }

  onSubmit() {
    if (this.submitting || !this.check.submit()) {
      return;
    }
    const request = new CalculationRequest();
    request.accountId = this.userForm.value.account.id;
    request.startDate = this.userForm.value.range.start;
    request.endDate = this.userForm.value.range.end;
    request.period = this.userForm.value.period;

    this.submitting = true;
    this.actionError = null;
    this.calculationService.submit(request)
      .pipe(finalize(() => this.submitting = false))
      .subscribe({
        next: job => {
          this.latestJobId = job.jobId;
          this.merge(job);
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

  isActive(job: CalculationJob): boolean {
    return isActive(job);
  }

  get anyActive(): boolean {
    return this.jobs.some(isActive);
  }

  periodLabel(job: CalculationJob): string {
    return this.periods.find(p => p.value === job.period)?.label ?? job.period;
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

  trackJob(index: number, job: CalculationJob): number {
    return job.jobId;
  }

  private act(job: CalculationJob, call: ReturnType<CalculationService['cancel']>) {
    this.busyJobs.add(job.jobId);
    this.actionError = null;
    call.pipe(finalize(() => this.busyJobs.delete(job.jobId)))
      .subscribe({
        next: updated => this.merge(updated),
        error: error => {
          this.actionError = apiErrorMessage(error);
          this.refresh();
        }
      });
  }

  /** Puts a job the backend just returned into the list and starts polling if it is active */
  private merge(job: CalculationJob) {
    const others = this.jobs.filter(j => j.jobId !== job.jobId);
    this.jobs = [job, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    this.updatePolling();
  }

  /** Loads the job list again, e.g. to pick up a job submitted elsewhere; polling then follows any active job */
  refresh() {
    this.load?.unsubscribe();
    this.refreshing = true;
    this.load = this.calculationService.recentJobs().pipe(finalize(() => this.refreshing = false)).subscribe({
      next: jobs => this.show(jobs),
      error: error => {
        this.loaded = true;
        this.refreshError = apiErrorMessage(error);
      }
    });
  }

  private show(jobs: CalculationJob[]) {
    this.jobs = jobs;
    this.loaded = true;
    this.refreshError = null;
    this.now = Date.now();
    this.updatePolling();
  }

  private updatePolling() {
    if (this.anyActive && !this.poll) {
      this.poll = timer(POLL_MS, POLL_MS).pipe(
        // A failed refresh is shown and the polling carries on: the backend may be restarting
        switchMap(() => this.calculationService.recentJobs().pipe(catchError(error => {
          this.refreshError = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(jobs => this.show(jobs));
    } else if (!this.anyActive) {
      this.stopPolling();
    }
  }

  private stopPolling() {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
