/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, Input, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {Subscription, timer} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {
  isActiveRun,
  ITEM_STATUS_LABELS,
  ItemStatus,
  RUN_STATUS_LABELS,
  ScheduleItem,
  ScheduleRun,
  statusBadge
} from '../../data/report-schedule';
import {ReportDocumentService} from '../../services/report-document.service';
import {ReportScheduleService} from '../../services/report-schedule.service';

export const RUN_PAGE_SIZE = 20;
export const ITEM_PAGE_SIZE = 50;
export const POLL_MS = 3000;

/**
 * A schedule's runs, newest first, refreshed every few seconds while one is queued or running. A run opens to its
 * accounts (server-paged, filtered by status) with the file each got, downloadable from Documents, and why one failed;
 * Retry failed queues a finished run's failed accounts again.
 */
@Component({
  selector: 'app-schedule-runs',
  templateUrl: './schedule-runs.component.html',
  styleUrls: ['../report-list/report-list.component.css', './schedule-runs.component.css'],
  standalone: false
})
export class ScheduleRunsComponent implements OnChanges, OnDestroy {

  @Input() scheduleId!: number;
  @Input() canManage = false;

  readonly statusBadge = statusBadge;
  readonly runStatusLabels = RUN_STATUS_LABELS;
  readonly itemStatusLabels = ITEM_STATUS_LABELS;
  readonly isActive = isActiveRun;
  runs: ScheduleRun[] = [];
  total = 0;
  page = 0;
  loading = false;
  error = '';
  note = '';
  /** The run whose accounts show */
  open: ScheduleRun | null = null;
  items: ScheduleItem[] = [];
  itemTotal = 0;
  itemPage = 0;
  itemStatus: ItemStatus | '' = '';
  itemsLoading = false;
  itemsError = '';
  retrying = new Set<number>();

  private poll?: Subscription;

  constructor(private schedules: ReportScheduleService, private documents: ReportDocumentService) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['scheduleId']) {
      this.page = 0;
      this.open = null;
      this.reload();
    }
  }

  ngOnDestroy(): void {
    this.poll?.unsubscribe();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / RUN_PAGE_SIZE));
  }

  get itemPageCount(): number {
    return Math.max(1, Math.ceil(this.itemTotal / ITEM_PAGE_SIZE));
  }

  goTo(page: number): void {
    if (page >= 0 && page < this.pageCount && page !== this.page) {
      this.page = page;
      this.reload();
    }
  }

  /** Reads the runs again (and the open run's accounts); polls while one is active */
  reload(quiet = false): void {
    if (this.scheduleId == null) {
      return;
    }
    this.poll?.unsubscribe();
    if (!quiet) {
      this.loading = true;
    }
    this.schedules.runs(this.scheduleId, this.page, RUN_PAGE_SIZE).pipe(finalize(() => this.loading = false)).subscribe({
      next: page => {
        this.error = '';
        this.runs = page.content ?? [];
        this.total = page.totalElements ?? this.runs.length;
        if (this.open) {
          const again = this.runs.find(r => r.runId === this.open!.runId);
          if (again) {
            const wasActive = isActiveRun(this.open);
            this.open = again;
            if (wasActive || isActiveRun(again)) {
              this.loadItems(true);
            }
          }
        }
        this.schedulePoll();
      },
      error: e => {
        this.error = apiErrorMessage(e);
        this.schedulePoll();
      }
    });
  }

  private schedulePoll(): void {
    if (this.runs.some(isActiveRun)) {
      this.poll = timer(POLL_MS).subscribe(() => this.reload(true));
    }
  }

  toggle(run: ScheduleRun): void {
    if (this.open?.runId === run.runId) {
      this.open = null;
      return;
    }
    this.open = run;
    this.itemPage = 0;
    this.itemStatus = run.failedCount > 0 && !isActiveRun(run) ? 'FAILED' : '';
    this.loadItems();
  }

  onItemStatus(status: ItemStatus | ''): void {
    this.itemStatus = status;
    this.itemPage = 0;
    this.loadItems();
  }

  goToItems(page: number): void {
    if (page >= 0 && page < this.itemPageCount && page !== this.itemPage) {
      this.itemPage = page;
      this.loadItems();
    }
  }

  loadItems(quiet = false): void {
    const run = this.open;
    if (!run) {
      return;
    }
    if (!quiet) {
      this.itemsLoading = true;
    }
    this.schedules.items(run.runId, this.itemStatus, this.itemPage, ITEM_PAGE_SIZE).pipe(finalize(() => this.itemsLoading = false)).subscribe({
      next: page => {
        this.itemsError = '';
        this.items = page.content ?? [];
        this.itemTotal = page.totalElements ?? this.items.length;
      },
      error: e => this.itemsError = apiErrorMessage(e)
    });
  }

  progress(run: ScheduleRun): number {
    return run.itemCount ? Math.round(100 * (run.doneCount + run.failedCount) / run.itemCount) : 0;
  }

  countsText(run: ScheduleRun): string {
    if (!run.itemCount) {
      return 'No accounts';
    }
    const parts = [`${run.doneCount} of ${run.itemCount} sent`];
    if (run.failedCount) {
      parts.push(`${run.failedCount} failed`);
    }
    if (run.runningCount) {
      parts.push(`${run.runningCount} running`);
    }
    return parts.join(', ');
  }

  datesText(run: ScheduleRun): string {
    if (!run.endDate) {
      return '';
    }
    return run.startDate ? `${run.startDate} to ${run.endDate}` : `As of ${run.endDate}`;
  }

  canRetry(run: ScheduleRun): boolean {
    return this.canManage && run.failedCount > 0 && !isActiveRun(run);
  }

  onRetry(run: ScheduleRun): void {
    this.note = '';
    this.error = '';
    this.retrying.add(run.runId);
    this.schedules.retryFailed(run.runId).pipe(finalize(() => this.retrying.delete(run.runId))).subscribe({
      next: again => {
        this.note = `Run of ${again.runDate}: ${run.failedCount} failed ${run.failedCount === 1 ? 'account' : 'accounts'} queued again.`;
        if (this.open?.runId === run.runId) {
          this.itemStatus = '';
          this.itemPage = 0;
        }
        this.reload(true);
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  fileName(item: ScheduleItem): string {
    const path = item.remotePath ?? '';
    return path.slice(path.lastIndexOf('/') + 1);
  }

  onDownload(item: ScheduleItem): void {
    if (item.documentId == null) {
      return;
    }
    const name = this.fileName(item) || `document-${item.documentId}`;
    this.documents.download({documentId: item.documentId, fileName: name}).subscribe({
      error: e => this.itemsError = apiErrorMessage(e)
    });
  }

  trackRun(_: number, run: ScheduleRun): number {
    return run.runId;
  }

  trackItem(_: number, item: ScheduleItem): number {
    return item.itemId;
  }
}
