/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {UntypedFormControl, UntypedFormGroup} from '@angular/forms';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {CacheResult} from '../../../../../models/cache-result';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {AccountService} from '../../../accountmgmt/services/account.service';
import {CompositeService} from '../../../accountmgmt/services/composite.service';
import {FormCheck, FormValidators} from '../../../common/form-validation/form-validation';
import {RematchSetup} from '../../data/gips';

export const MEMBERS_TAB = 0;
export const JOBS_TAB = 2;
const ANY = 'DEFAULT';

/**
 * PMA > GIPS Composites: pick a composite, then its members by month, the exceptions to its rule and the jobs that
 * calculate it. The composite itself, its settings and its fees are kept on the Account screen.
 */
@Component({
  selector: 'app-gips-workspace',
  templateUrl: './gips-workspace.component.html',
  styleUrls: ['./gips-workspace.component.css'],
  standalone: false
})
export class GipsWorkspaceComponent implements OnInit, OnDestroy {
  readonly form = new UntypedFormGroup({composite: new UntypedFormControl(null, [FormValidators.picked])});
  readonly check = new FormCheck(this.form);
  readonly findComposites: (text: string) => Observable<CacheResult<number>[]>;

  /** The picked composite, or null */
  composite: CompositeSettings | null = null;
  loading = false;
  activeTab = MEMBERS_TAB;
  /** Months that have to be matched again since an exception changed, or null */
  rematch: RematchSetup | null = null;
  /** What the Jobs form is filled in with, when the user asks for it */
  jobSetup: RematchSetup | null = null;

  private request?: Subscription;
  private picks?: Subscription;

  constructor(accountService: AccountService, private compositeService: CompositeService) {
    this.findComposites = text => accountService.findComposites(text);
  }

  ngOnInit(): void {
    this.picks = this.form.get('composite')!.valueChanges.subscribe(value => {
      const id = value?.id ?? null;
      if (id !== (this.composite?.account?.accountId ?? null)) {
        this.pick(id);
      }
    });
  }

  ngOnDestroy(): void {
    this.picks?.unsubscribe();
    this.request?.unsubscribe();
  }

  /** "Large Cap Growth · any asset type · North America" */
  get rule(): string {
    const a = this.composite?.account;
    return !a ? '' : [
      a.styleId === ANY ? 'any style' : a.styleName,
      a.assetId === ANY ? 'any asset type' : a.assetName,
      a.regionId === ANY ? 'any region' : a.regionName
    ].join(' · ');
  }

  /** A job finished: its months may have changed */
  onCalculated(): void {
    if (this.composite?.account) {
      this.load(this.composite.account.accountId);
    }
  }

  onRematchStarted(from: string): void {
    if (this.rematch && from <= this.rematch.from) {
      this.rematch = null;
    }
  }

  onExceptionChanged(setup: RematchSetup): void {
    // several in a row: one job from the earliest month covers them all
    this.rematch = this.rematch && this.rematch.from <= setup.from ? this.rematch : setup;
  }

  setUpJob(): void {
    this.jobSetup = this.rematch && {...this.rematch};
    this.activeTab = JOBS_TAB;
  }

  private pick(accountId: number | null): void {
    this.request?.unsubscribe();
    this.composite = null;
    this.rematch = null;
    this.jobSetup = null;
    if (accountId) {
      this.load(accountId);
    }
  }

  private load(accountId: number): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.compositeService.findSettings(accountId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({next: composite => this.composite = composite, error: () => undefined});
  }
}
