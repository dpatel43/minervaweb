/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {UntypedFormControl, UntypedFormGroup} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {localDate} from '../../../accountmgmt/data/dates';
import {FormCheck, FormValidators} from '../../../common/form-validation/form-validation';
import {CompositeReturn, ReturnPeriod} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

/** A month with every version of its return */
interface Month {
  startDate: string;
  endDate: string;
  /** In force; null when a job found no accounts for the month any more */
  current: CompositeReturn | null;
  /** The replaced ones, the latest first */
  earlier: CompositeReturn[];
}

/** A composite's monthly returns with their earlier versions, or its yearly ones */
@Component({
  selector: 'app-gips-returns',
  templateUrl: './gips-returns.component.html',
  styleUrls: ['./gips-returns.component.css'],
  standalone: false
})
export class GipsReturnsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) composite!: CompositeSettings;

  readonly periods: { value: ReturnPeriod, label: string }[] = [{value: 'M', label: 'Monthly'}, {value: 'Y', label: 'Yearly'}];
  readonly form = new UntypedFormGroup({
    period: new UntypedFormControl('M'),
    // optional: empty means from the first or to the last month
    start: new UntypedFormControl(null),
    end: new UntypedFormControl(null)
  }, {validators: FormValidators.dateOrder()});
  readonly check = new FormCheck(this.form);

  months: Month[] = [];
  years: CompositeReturn[] = [];
  /** What the rows are, which the form may be ahead of */
  shownPeriod: ReturnPeriod = 'M';
  loading = false;
  loaded = false;
  /** The benchmarks of the rows, earlier versions too. With one its name shows above the table, with more beside each return */
  benchmarks: string[] = [];
  /** The month whose earlier versions show, by its start date, or null */
  openMonth: string | null = null;

  private compositeId = 0;
  private request?: Subscription;
  private readonly changes: Subscription;

  constructor(private gipsService: GipsService, @Inject(LOCALE_ID) private locale: string) {
    this.changes = this.form.valueChanges.subscribe(() => this.load());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['composite']) {
      return;
    }
    const id = this.composite.account!.accountId;
    if (id !== this.compositeId) {
      this.compositeId = id;
      this.form.reset({period: this.form.value.period, start: null, end: null}, {emitEvent: false});
    }
    // also after a job, which may have changed them
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.changes.unsubscribe();
  }

  /** The months the actual dates span; more than monthsLinked when some in between have no return */
  monthsSpanned(row: CompositeReturn): number {
    const from = localDate(row.actualStartDate);
    const to = localDate(row.actualEndDate);
    return 12 * (to.getFullYear() - from.getFullYear()) + to.getMonth() - from.getMonth() + 1;
  }

  load(): void {
    this.request?.unsubscribe();
    this.openMonth = null;
    if (this.form.invalid) {
      return;
    }
    const {period, start, end} = this.form.value;
    this.loading = true;
    const request = {accountId: this.compositeId, startDate: this.iso(start), endDate: this.iso(end), period};
    // months come with all their versions, so one that lost its accounts shows too
    this.request = (period === 'M' ? this.gipsService.findReturnVersions(request) : this.gipsService.findReturns(request))
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: rows => {
          this.months = period === 'M' ? this.byMonth(rows ?? []) : [];
          this.years = period === 'Y' ? rows ?? [] : [];
          this.benchmarks = [...new Set((rows ?? []).map(r => r.benchmarkName).filter((name): name is string => !!name))];
          this.shownPeriod = period;
          this.loaded = true;
        },
        // the page alert shows the API's message; rows of another choice mustn't stay
        error: () => {
          this.months = [];
          this.years = [];
          this.benchmarks = [];
          this.loaded = false;
        }
      });
  }

  /** How many months or years have a return in force */
  get count(): number {
    return this.shownPeriod === 'M' ? this.months.filter(m => m.current).length : this.years.length;
  }

  toggleVersions(month: Month): void {
    this.openMonth = this.openMonth === month.startDate ? null : month.startDate;
  }

  private byMonth(versions: CompositeReturn[]): Month[] {
    const months = new Map<string, Month>();
    for (const v of versions) {
      const month = months.get(v.startDate) ?? {startDate: v.startDate, endDate: v.endDate, current: null, earlier: []};
      months.set(v.startDate, month);
      if (v.supersededAt) {
        month.earlier.push(v);
      } else {
        month.current = v;
      }
    }
    return [...months.values()];
  }

  private iso(date: Date | null): string | null {
    return date ? formatDate(date, 'yyyy-MM-dd', this.locale) : null;
  }
}
