/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Input, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {BlendRebalance, RebalanceReason} from '../data/blend';
import {BlendService} from '../services/blend.service';

export const REASON_LABELS: Record<RebalanceReason, string> = {
  START: 'Start',
  NEW_VERSION: 'New version',
  SCHEDULED: 'Scheduled'
};

/**
 * Read only: a blend's rebalances, newest first, as its daily run logged them: the blend's value then and each Index's
 * weight before (drifted) and after (target). Paged, since a daily blend rebalances every date.
 */
@Component({
  selector: 'app-blend-rebalances',
  templateUrl: './blend-rebalances.component.html',
  styles: [`.blend-rebalances-table tr.rebalance-first:not(:first-child) > td {
    border-top: 2px solid var(--app-border);
  }`],
  standalone: false
})
export class BlendRebalancesComponent implements OnChanges, OnDestroy {
  @Input({required: true}) accountId!: number;

  readonly pageSizeOptions = [10, 25, 50, 100];
  readonly reasonLabels = REASON_LABELS;
  rows: BlendRebalance[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 10;
  loading = false;

  private request?: Subscription;

  constructor(private blendService: BlendService) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['accountId']) {
      this.pageIndex = 0;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  load(): void {
    this.request?.unsubscribe();
    if (!this.accountId) {
      this.rows = [];
      this.total = 0;
      return;
    }
    this.loading = true;
    this.request = this.blendService.findRebalances(this.accountId, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.total = page?.totalElements ?? 0;
        },
        error: () => undefined
      });
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  /** Target minus drifted, in percentage points; null on the first date */
  change(drifted: number | null, target: number): number | null {
    return drifted == null ? null : target - drifted;
  }

  /** The change with 4 decimals, negatives in accounting brackets */
  changeText(drifted: number | null, target: number): string {
    const c = this.change(drifted, target);
    if (c == null) {
      return '';
    }
    const text = Math.abs(c).toLocaleString('en-US', {minimumFractionDigits: 4, maximumFractionDigits: 4});
    return c < 0 && text !== '0.0000' ? `(${text})` : text;
  }
}
