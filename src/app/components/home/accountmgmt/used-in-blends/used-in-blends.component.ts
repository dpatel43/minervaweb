/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {BlendUse} from '../data/blend';
import {BlendService} from '../services/blend.service';

/** Read only: the blend versions an Index is in, with the dates and its weight; a row opens that blend */
@Component({
  selector: 'app-used-in-blends',
  templateUrl: './used-in-blends.component.html',
  standalone: false
})
export class UsedInBlendsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) accountId!: number;
  /** Opens a blend by id */
  @Output() openAccount = new EventEmitter<number>();
  /** How many blend versions use the Index, once loaded */
  @Output() usedCount = new EventEmitter<number>();

  readonly pageSizeOptions = [25, 50, 100];
  rows: BlendUse[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 25;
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
    this.request = this.blendService.findUses(this.accountId, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.total = page?.totalElements ?? 0;
          this.usedCount.emit(this.total);
        },
        error: () => undefined
      });
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }
}
