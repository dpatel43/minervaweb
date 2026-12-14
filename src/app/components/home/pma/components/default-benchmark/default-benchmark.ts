/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormGroup} from '@angular/forms';
import {of} from 'rxjs';
import {catchError, distinctUntilChanged, map, switchMap} from 'rxjs/operators';
import {ownErrorHandling} from '../../../../../services/api-error';
import {AccountService} from '../../../accountmgmt/services/account.service';

/**
 * Fills the form's `benchmark` with the default benchmark of the `account` when one is picked. A benchmark the user
 * chose stays; one filled in here goes when another account is picked. Call it in a component's constructor.
 * For the screens that need a benchmark; where it is optional (Summary, History) the report is for the account alone
 * unless the user picks one.
 */
export function fillDefaultBenchmark(form: FormGroup): void {
  const accountService = inject(AccountService);
  const account = form.get('account')!;
  const benchmark = form.get('benchmark')!;
  /** The item filled in last. Anything the user picks or types is another object, even the same benchmark */
  let filled: { id: number, displayValue: string } | null = null;

  account.valueChanges.pipe(
    // text that isn't picked yet has no id; that also drops an answer still on its way
    map(value => (value?.id ?? null) as number | null),
    distinctUntilChanged(),
    switchMap(id => {
      if (id === null) {
        return of(null);
      }
      if (filled && benchmark.value === filled) {
        benchmark.setValue(null);
      }
      // it is only a convenience: when it fails, the user picks the benchmark
      return accountService.findAccount(id, ownErrorHandling()).pipe(catchError(() => of(null)));
    }),
    takeUntilDestroyed()
  ).subscribe(detail => {
    if (detail?.defaultBenchmarkId && !benchmark.value) {
      filled = {id: detail.defaultBenchmarkId, displayValue: detail.defaultBenchmarkName ?? String(detail.defaultBenchmarkId)};
      benchmark.setValue(filled);
    }
  });
}
