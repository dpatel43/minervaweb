/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, Output} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {EMPTY, Observable, Subscription, timer} from 'rxjs';
import {catchError, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {downloadBlob} from '../../../../common/table-export/table-export';
import {
  ACCOUNT_STATUS_LABELS, AccountLevel, duration, fileSize, isActiveRun, LEVEL_LABELS, PMA_WORKFLOW, RUN_STATUS_LABELS, statusBadge, WorkflowAccount,
  WorkflowRun, WorkflowRunDetail, WorkflowStep
} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';

export const DETAIL_POLL_MS = 3000;

const TAB_LABELS: Record<AccountLevel, string> = {
  ACCOUNT: 'Accounts', BLEND: 'Blended benchmarks', FOF: 'Funds of funds', COMPOSITE: 'Composites'
};

/** A level tab over the accounts table: its rows and how many failed */
interface LevelTab {
  level: AccountLevel | null;
  label: string;
  total: number;
  failed: number;
}

/**
 * One run: its steps, its files (rejected lines to download), the accounts it recalculated by level, and its log.
 * Polls every {@link DETAIL_POLL_MS} while the run is queued or running. Cancel stops it at the next step; Retry runs
 * its failed accounts again.
 */
@Component({
  selector: 'app-workflow-run-detail',
  templateUrl: './workflow-run-detail.component.html',
  styleUrls: ['./workflow-run-detail.component.css'],
  standalone: false
})
export class WorkflowRunDetailComponent implements OnChanges, OnDestroy {
  @Input({required: true}) runId!: number;
  @Output() back = new EventEmitter<void>();

  readonly statusBadge = statusBadge;
  readonly runLabels = RUN_STATUS_LABELS;
  readonly accountLabels = ACCOUNT_STATUS_LABELS;
  readonly levelLabels = LEVEL_LABELS;
  readonly fileSize = fileSize;
  readonly duration = duration;
  readonly pageSizeOptions = [25, 50, 100];

  detail: WorkflowRunDetail | null = null;
  error: string | null = null;
  actionError: string | null = null;
  busy = false;
  showAllEvents = false;

  levelTabs: LevelTab[] = [];
  level: AccountLevel | null = null;
  accountStatus = '';
  accounts: WorkflowAccount[] = [];
  accountsTotal = 0;
  accountsPage = 0;
  accountsSize = 25;
  accountsError: string | null = null;

  private load?: Subscription;
  private accountsLoad?: Subscription;
  private poll: Subscription | null = null;

  constructor(private workflowService: WorkflowService) {
  }

  ngOnChanges(): void {
    this.detail = null;
    this.level = null;
    this.accountStatus = '';
    this.accountsPage = 0;
    this.refresh();
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.accountsLoad?.unsubscribe();
    this.stopPolling();
  }

  get run(): WorkflowRun | null {
    return this.detail?.run ?? null;
  }

  /** A PMA run recalculates accounts: only it has the accounts card */
  get isPma(): boolean {
    return (this.run?.workflowType ?? PMA_WORKFLOW) === PMA_WORKFLOW;
  }

  get active(): boolean {
    return !!this.run && isActiveRun(this.run);
  }

  get events() {
    const events = this.detail?.events ?? [];
    return this.showAllEvents ? events : events.slice(0, 8);
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.load = this.workflowService.run(this.runId).subscribe({
      next: detail => this.show(detail),
      error: error => this.error = apiErrorMessage(error)
    });
  }

  cancel(): void {
    this.act(this.workflowService.cancel(this.runId));
  }

  retry(): void {
    this.act(this.workflowService.retry(this.runId));
  }

  pickLevel(level: AccountLevel | null): void {
    this.level = level;
    this.accountsPage = 0;
    this.loadAccounts();
  }

  pickStatus(status: string): void {
    this.accountStatus = status;
    this.accountsPage = 0;
    this.loadAccounts();
  }

  onAccountsPage(event: PageEvent): void {
    this.accountsPage = event.pageIndex;
    this.accountsSize = event.pageSize;
    this.loadAccounts();
  }

  downloadRunRejects(): void {
    this.download(this.workflowService.runRejects(this.runId), `WF-${this.runId}-rejected-lines.csv`);
  }

  downloadFileRejects(fileId: number, fileName: string): void {
    this.download(this.workflowService.fileRejects(fileId), fileName.replace(/\.csv$/i, '') + '-rejected-lines.csv');
  }

  stepNumber(step: WorkflowStep): number {
    return (this.detail?.steps ?? []).indexOf(step) + 1;
  }

  stepIcon(step: WorkflowStep): string {
    switch (step.status) {
      case 'DONE':
        return 'bi-check-circle-fill text-success';
      case 'PARTIAL':
        return 'bi-exclamation-circle-fill text-warning';
      case 'FAILED':
        return 'bi-x-circle-fill text-danger';
      case 'RUNNING':
      case 'WAITING':
        return 'bi-arrow-repeat text-primary';
      case 'SKIPPED':
        return 'bi-dash-circle text-body-secondary';
      default:
        return 'bi-circle text-body-secondary';
    }
  }

  stepStatusLabel(step: WorkflowStep): string {
    switch (step.status) {
      case 'WAITING':
        return 'Waiting for jobs';
      case 'PENDING':
        return 'Not started';
      default:
        return step.status.charAt(0) + step.status.slice(1).toLowerCase();
    }
  }

  /** e.g. "17:05" today, "15 Dec 17:05" before */
  time(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const date = new Date(iso);
    const clock = date.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
    return date.toDateString() === new Date().toDateString() ? clock
      : date.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + ' ' + clock;
  }

  /** The job numbers of a row, for its Jobs column */
  jobs(account: WorkflowAccount): string {
    return [account.dayJobId && 'DAY ' + account.dayJobId, account.monthJobId && 'MONTH ' + account.monthJobId,
      account.gipsJobId && 'GIPS ' + account.gipsJobId].filter(Boolean).join(' · ');
  }

  trackAccount(index: number, account: WorkflowAccount): number {
    return account.id;
  }

  private act(call: Observable<WorkflowRun>): void {
    this.busy = true;
    this.actionError = null;
    call.pipe(finalize(() => this.busy = false)).subscribe({
      next: () => this.refresh(),
      error: error => this.actionError = apiErrorMessage(error)
    });
  }

  private download(call: Observable<string>, fileName: string): void {
    this.actionError = null;
    call.subscribe({
      next: text => downloadBlob(new Blob([text], {type: 'text/csv;charset=utf-8'}), fileName),
      error: error => this.actionError = apiErrorMessage(error)
    });
  }

  private show(detail: WorkflowRunDetail): void {
    const first = !this.detail;
    this.detail = detail;
    this.error = null;
    this.levelTabs = this.buildTabs(detail);
    if (this.isPma && (first || this.active || this.accounts.length < this.accountsSize)) {
      this.loadAccounts();
    }
    this.updatePolling();
  }

  private buildTabs(detail: WorkflowRunDetail): LevelTab[] {
    const levels: AccountLevel[] = ['ACCOUNT', 'BLEND', 'FOF', 'COMPOSITE'];
    const tabs: LevelTab[] = [{level: null, label: 'All', total: 0, failed: 0}];
    for (const level of levels) {
      const counts = detail.accountCounts.filter(c => c.level === level);
      const total = counts.reduce((sum, c) => sum + c.count, 0);
      const failed = counts.filter(c => c.name === 'FAILED').reduce((sum, c) => sum + c.count, 0);
      tabs[0].total += total;
      tabs[0].failed += failed;
      if (total) {
        tabs.push({level, label: TAB_LABELS[level], total, failed});
      }
    }
    return tabs;
  }

  private loadAccounts(): void {
    this.accountsLoad?.unsubscribe();
    this.accountsLoad = this.workflowService.accounts(this.runId, this.level, this.accountStatus || null, this.accountsPage,
      this.accountsSize).subscribe({
      next: page => {
        this.accounts = page.content ?? [];
        this.accountsTotal = page.totalElements ?? 0;
        this.accountsError = null;
      },
      error: error => this.accountsError = apiErrorMessage(error)
    });
  }

  private updatePolling(): void {
    if (this.active && !this.poll) {
      this.poll = timer(DETAIL_POLL_MS, DETAIL_POLL_MS).pipe(
        switchMap(() => this.workflowService.run(this.runId).pipe(catchError(error => {
          this.error = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(detail => this.show(detail));
    } else if (!this.active) {
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
