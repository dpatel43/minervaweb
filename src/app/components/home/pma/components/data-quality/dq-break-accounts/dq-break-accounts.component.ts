/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, OnInit, Output, SimpleChanges} from '@angular/core';
import {UntypedFormControl} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Sort} from '@angular/material/sort';
import {Subscription} from 'rxjs';
import {debounceTime, distinctUntilChanged, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {BreakAccount, BreakStatus, RuleFrequency} from '../../../data/data-quality';
import {DataQualityService} from '../../../services/data-quality.service';

/** What the account list shows: set by the dashboard's last Retrieve and its rule and status filters */
export interface DqQuery {
  frequency: RuleFrequency;
  /** yyyy-MM-dd */
  date: string;
  ruleId: number | null;
  status: BreakStatus | null;
}

export const ACCOUNT_COLUMNS: { key: keyof BreakAccount, label: string, num: boolean, width: number }[] = [
  {key: 'accountCode', label: 'Account', num: false, width: 140},
  {key: 'accountName', label: 'Name', num: false, width: 280},
  {key: 'open', label: 'Open', num: true, width: 90},
  {key: 'approved', label: 'Approved', num: true, width: 90},
  {key: 'cleared', label: 'Cleared', num: true, width: 90},
  {key: 'rules', label: 'Rules broken', num: true, width: 100}
];

/** The accounts with breaks on the date, server-paged and sorted; a click opens the account's breaks */
@Component({
  selector: 'app-dq-break-accounts',
  templateUrl: './dq-break-accounts.component.html',
  styleUrls: ['./dq-break-accounts.component.css'],
  standalone: false
})
export class DqBreakAccountsComponent implements OnInit, OnChanges, OnDestroy {
  @Input({required: true}) query!: DqQuery;
  @Output() open = new EventEmitter<BreakAccount>();

  readonly columns = ACCOUNT_COLUMNS;
  readonly displayedColumns = ACCOUNT_COLUMNS.map(c => c.key);
  readonly pageSizeOptions = [50, 100, 250, 500];
  /** Part of an account code or name */
  readonly text = new UntypedFormControl('');

  rows: BreakAccount[] = [];
  totalRows = 0;
  pageIndex = 0;
  pageSize = 100;
  /** Most open breaks first, until the user sorts */
  sort: Sort = {active: 'open', direction: 'desc'};
  loading = false;
  loaded = false;
  error: string | null = null;

  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(private dataQualityService: DataQualityService, @Inject(LOCALE_ID) private locale: string) {
  }

  ngOnInit(): void {
    this.subscriptions.add(this.text.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
      this.pageIndex = 0;
      this.load();
    }));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['query']) {
      this.pageIndex = 0;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.pageIndex = 0;
    this.load();
  }

  /** The same page again, e.g. after an approval changed the counts */
  load(): void {
    if (!this.query) {
      return;
    }
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.dataQualityService.findBreakAccounts(this.query.frequency, this.query.date,
      {ruleId: this.query.ruleId, status: this.query.status, text: this.text.value ?? ''},
      {page: this.pageIndex, size: this.pageSize, sort: this.sort.direction ? this.sort.active : '', direction: this.sort.direction})
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.totalRows = page?.totalElements ?? 0;
          this.loaded = true;
          this.error = null;
        },
        error: error => this.error = apiErrorMessage(error)
      });
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 accounts';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} accounts`;
  }

  get emptyNote(): string {
    const status = this.query?.status ? `${this.query.status.toLowerCase()} ` : '';
    return this.text.value?.trim() ? `No account with ${status}breaks matches "${this.text.value.trim()}".`
      : `No ${status}breaks for this date.`;
  }

  value(row: BreakAccount, key: keyof BreakAccount): string | number {
    return row[key];
  }
}
