/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate, formatNumber} from '@angular/common';
import {UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {MatDatepicker} from '@angular/material/datepicker';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {lastDayOfMonth, localDate} from '../../../accountmgmt/data/dates';
import {FormCheck} from '../../../common/form-validation/form-validation';
import {CompositeMember} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

/** The accounts that match a composite's rule in a month: those in it, and those left out with the reason */
@Component({
  selector: 'app-gips-members',
  templateUrl: './gips-members.component.html',
  styleUrls: ['./gips-members.component.css'],
  standalone: false
})
export class GipsMembersComponent implements OnChanges, OnDestroy {
  @Input({required: true}) composite!: CompositeSettings;

  readonly pageSizeOptions = [50, 100, 250];
  readonly showOptions: { value: boolean | null, label: string }[] = [
    {value: null, label: 'All'}, {value: false, label: 'In the composite'}, {value: true, label: 'Left out'}
  ];
  /** month: any day of it; excluded: see CompositeMembersRequest */
  readonly form = new UntypedFormGroup({
    month: new UntypedFormControl(null, [Validators.required]),
    excluded: new UntypedFormControl(null)
  });
  readonly check = new FormCheck(this.form, [['matDatepickerMin', 'Not built'], ['matDatepickerMax', 'Not built']]);

  rows: CompositeMember[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 50;
  loading = false;
  loaded = false;

  private compositeId = 0;
  /** The month and filter last loaded */
  private shown = '';
  private request?: Subscription;
  private readonly changes: Subscription;

  constructor(private gipsService: GipsService, @Inject(LOCALE_ID) private locale: string) {
    this.changes = this.form.valueChanges.subscribe(() => {
      // the datepicker also reports a change when only its min and max move
      if (this.selection() !== this.shown) {
        this.pageIndex = 0;
        this.load();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['composite']) {
      return;
    }
    const id = this.composite.account!.accountId;
    const shown: Date | null = this.form.value.month;
    // after a job the same month stays, with its new members, as long as it is still built
    const keep = id === this.compositeId && shown && this.minDate && this.maxDate && shown >= this.minDate && shown <= this.maxDate;
    this.compositeId = id;
    this.form.setValue({month: keep ? shown : this.maxDate, excluded: keep ? this.form.value.excluded : null}, {emitEvent: false});
    this.pageIndex = 0;
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.changes.unsubscribe();
  }

  get minDate(): Date | null {
    return this.composite.membersFrom ? localDate(this.composite.membersFrom) : null;
  }

  get maxDate(): Date | null {
    return this.composite.membersTo ? localDate(this.composite.membersTo) : null;
  }

  onMonth(month: Date, picker: MatDatepicker<Date>): void {
    this.form.get('month')!.setValue(lastDayOfMonth(month));
    picker.close();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  why(member: CompositeMember): string {
    if (member.overrideId != null) {
      return member.exclusion ? 'Left out by an exception' : 'Included by an exception';
    }
    return member.exclusionLabel ?? 'Matches the rule';
  }

  /** "850,000, minimum 1,000,000", "12.5% flow, limit 10%", or the exception's reason */
  detail(member: CompositeMember): string {
    if (member.overrideId != null) {
      return member.overrideReason ?? '';
    }
    if (member.actual == null || member.limit == null) {
      return '';
    }
    const show = (value: number) => formatNumber(value, this.locale, '1.0-2');
    return member.exclusion === 'CASH_FLOW' ? `${show(member.actual)}% flow, limit ${show(member.limit)}%`
      : `${show(member.actual)}, minimum ${show(member.limit)}`;
  }

  load(): void {
    this.request?.unsubscribe();
    this.rows = [];
    this.total = 0;
    this.loaded = false;
    this.shown = this.selection();
    const {month, excluded} = this.form.value;
    if (!month || !this.minDate || !this.maxDate || month < this.minDate || month > this.maxDate) {
      return;
    }
    this.loading = true;
    this.request = this.gipsService.findMembers(
      {accountId: this.compositeId, asOfDate: formatDate(month, 'yyyy-MM-dd', this.locale), excluded}, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.total = page?.totalElements ?? 0;
          this.loaded = true;
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  private selection(): string {
    const {month, excluded} = this.form.value;
    return `${month ? formatDate(month, 'yyyy-MM-dd', this.locale) : ''}|${excluded}`;
  }
}
