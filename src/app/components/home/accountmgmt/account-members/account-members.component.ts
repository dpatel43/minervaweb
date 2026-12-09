/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, OnInit, Output, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {FormBuilder, FormGroup, UntypedFormControl, Validators} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Observable, Subscription} from 'rxjs';
import {debounceTime, distinctUntilChanged, finalize} from 'rxjs/operators';
import {FormCheck, FormValidators} from '../../common/form-validation/form-validation';
import {AccountMember, AccountMembersChange} from '../data/account';
import {AccountService} from '../services/account.service';
import {CacheResult} from '../../../../models/cache-result';

/**
 * A fund of funds' members: dated periods during which a Fund's holdings count in the fund of funds. A fund of
 * funds can have many, so they are listed a page at a time. Every add, date change and remove is saved at once,
 * separately from the account's Save; the API checks it (Funds only, no overlapping periods of one member) and
 * the page alert shows its message when it refuses.
 */
@Component({
  selector: 'app-account-members',
  templateUrl: './account-members.component.html',
  styleUrls: ['./account-members.component.css'],
  standalone: false
})
export class AccountMembersComponent implements OnInit, OnChanges, OnDestroy {
  /** The fund of funds; 0 while it isn't created yet */
  @Input({required: true}) accountId!: number;
  /** All its membership periods, whatever the filter */
  @Input() memberCount = 0;
  /** The new count after a change */
  @Output() memberCountChange = new EventEmitter<number>();

  readonly pageSizeOptions = [25, 50, 100];
  /** Filters the table by part of a member's code or name */
  readonly filter = new UntypedFormControl('');
  /** The add row: a Fund, its start date and an optional end date */
  readonly addForm: FormGroup;
  readonly addCheck: FormCheck;
  /** The row whose dates are being edited */
  readonly editForm: FormGroup;
  readonly editCheck: FormCheck;
  /** Only Funds can be members, so the picker searches Funds only */
  readonly findFunds: (text: string) => Observable<CacheResult<number>[]>;

  rows: AccountMember[] = [];
  /** Periods matching the filter */
  total = 0;
  pageIndex = 0;
  pageSize = 25;
  loading = false;
  /** A change is being saved */
  busy = false;
  note = '';
  /** The configId of the row being edited, or null */
  editingId: number | null = null;

  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private accountService: AccountService, @Inject(LOCALE_ID) private locale: string) {
    this.findFunds = text => this.accountService.findFunds(text);
    this.addForm = formBuilder.group({
      fund: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
      start: new UntypedFormControl(null, [Validators.required]),
      // optional: empty means the member is still in
      end: new UntypedFormControl(null)
    }, {validators: FormValidators.dateOrder()});
    this.addCheck = new FormCheck(this.addForm);
    this.editForm = formBuilder.group({
      start: new UntypedFormControl(null, [Validators.required]),
      end: new UntypedFormControl(null)
    }, {validators: FormValidators.dateOrder()});
    this.editCheck = new FormCheck(this.editForm);
  }

  ngOnInit(): void {
    this.subscriptions.add(this.filter.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
      this.pageIndex = 0;
      this.load();
    }));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['accountId']) {
      this.pageIndex = 0;
      this.note = '';
      this.editingId = null;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.accountId;
  }

  /** The current page for the filter; nothing for a fund of funds not created yet */
  load(): void {
    this.request?.unsubscribe();
    if (this.isNew) {
      this.rows = [];
      this.total = 0;
      return;
    }
    this.loading = true;
    this.request = this.accountService.findMembers(this.accountId, this.filter.value ?? '', this.pageIndex, this.pageSize)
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

  label(row: AccountMember): string {
    const code = row.accountCode?.trim();
    return code && row.accountName ? `${code} · ${row.accountName}` : code || row.accountName || String(row.accountId);
  }

  add(): void {
    if (this.busy || !this.addCheck.submit()) {
      return;
    }
    const v = this.addForm.value;
    const fund = v.fund as CacheResult<number>;
    this.change({add: [{childAccountId: fund.id, startDate: this.iso(v.start)!, endDate: this.iso(v.end)}]},
      `Added ${fund.displayValue}`, () => {
        this.addForm.reset({fund: null, start: null, end: null});
        this.addCheck.submitted = false;
      });
  }

  edit(row: AccountMember): void {
    this.editingId = row.configId;
    this.editForm.reset({start: localDate(row.startDate), end: row.endDate ? localDate(row.endDate) : null});
    this.editCheck.submitted = false;
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  saveEdit(row: AccountMember): void {
    if (this.busy || !this.editCheck.submit()) {
      return;
    }
    const v = this.editForm.value;
    this.change({update: [{configId: row.configId, startDate: this.iso(v.start)!, endDate: this.iso(v.end)}]},
      `Changed ${row.accountCode?.trim()}'s dates`, () => this.editingId = null);
  }

  remove(row: AccountMember): void {
    if (this.busy || !window.confirm(`Take ${this.label(row)} (${this.period(row)}) out of this fund of funds?`)) {
      return;
    }
    // the last row of a later page: show the page before it
    if (this.rows.length === 1 && this.pageIndex > 0) {
      this.pageIndex--;
    }
    this.change({remove: [row.configId]}, `Removed ${row.accountCode?.trim()}`);
  }

  /** "01/01/2026 to open" */
  period(row: AccountMember): string {
    const show = (iso: string) => formatDate(localDate(iso), 'MM/dd/yyyy', this.locale);
    return `${show(row.startDate)} to ${row.endDate ? show(row.endDate) : 'open'}`;
  }

  /** Saved at once; then the count and the page reload */
  private change(change: AccountMembersChange, done: string, after?: () => void): void {
    if (this.isNew || this.busy) {
      return;
    }
    this.busy = true;
    this.note = '';
    this.accountService.changeMembers(this.accountId, change)
      .pipe(finalize(() => this.busy = false))
      .subscribe({
        next: result => {
          this.note = done;
          this.memberCountChange.emit(result.memberCount);
          after?.();
          this.load();
        },
        // the page alert shows the API's message, e.g. overlapping periods
        error: () => undefined
      });
  }

  private iso(date: Date | null): string | null {
    return date ? formatDate(date, 'yyyy-MM-dd', this.locale) : null;
  }
}

/** A yyyy-MM-dd date as local midnight, as the datepicker uses */
function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
