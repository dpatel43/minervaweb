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
import {AccountMember} from '../data/account';
import {AccountService} from '../services/account.service';

/** Read only: the funds of funds and composites a Fund is, or was, a member of, with the dates; a row opens that account */
@Component({
  selector: 'app-account-member-of',
  templateUrl: './account-member-of.component.html',
  standalone: false
})
export class AccountMemberOfComponent implements OnChanges, OnDestroy {
  @Input({required: true}) accountId!: number;
  /** Opens one of them by id */
  @Output() openAccount = new EventEmitter<number>();

  readonly pageSizeOptions = [25, 50, 100];
  rows: AccountMember[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 25;
  loading = false;

  private request?: Subscription;

  constructor(private accountService: AccountService) {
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
    this.request = this.accountService.findMemberOf(this.accountId, this.pageIndex, this.pageSize)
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
}
