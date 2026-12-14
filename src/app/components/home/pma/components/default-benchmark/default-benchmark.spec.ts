/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {HttpTestingController} from '@angular/common/http/testing';
import {EnvironmentInjector, createEnvironmentInjector, runInInjectionContext, Type} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {FormControl, FormGroup} from '@angular/forms';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {provideRouter} from '@angular/router';
import {EffectsModule} from '@ngrx/effects';
import {StoreModule} from '@ngrx/store';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {PmaModule} from '../../pma.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AttributionComponent} from '../attribution/attribution.component';
import {DashboardComponent} from '../dashboard/dashboard.component';
import {PmaHistoryComponent} from '../pma-history/pma-history.component';
import {PMAExportComponent} from '../pmaexport/pmaexport.component';
import {fillDefaultBenchmark} from './default-benchmark';

const GROWTH = {id: 100010, displayValue: 'Growth Equity'};
const GLOBAL = {id: 200055, displayValue: 'Global 050'};
const SP500 = {defaultBenchmarkId: 100009, defaultBenchmarkName: 'S&P 500'};

describe('fillDefaultBenchmark', () => {
  let form: FormGroup;
  let http: HttpTestingController;
  let injector: EnvironmentInjector;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: apiTestingProviders});
    http = TestBed.inject(HttpTestingController);
    form = new FormGroup({account: new FormControl<any>(null), benchmark: new FormControl<any>(null)});
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    runInInjectionContext(injector, () => fillDefaultBenchmark(form));
  });

  afterEach(() => http.verify());

  const request = (id: number) => http.expectOne(r => r.url.endsWith(`/api/accounts/${id}`));
  const pick = (account: { id: number }, detail: object) => {
    form.get('account')!.setValue(account);
    request(account.id).flush(detail);
  };

  it('fills in the default benchmark of the picked account, asking once', () => {
    form.get('account')!.setValue('gro');
    http.expectNone(() => true);
    form.get('account')!.setValue(GROWTH);
    form.get('account')!.setValue(GROWTH);
    request(GROWTH.id).flush(SP500);

    expect(form.value.benchmark).toEqual({id: 100009, displayValue: 'S&P 500'});
  });

  it('replaces or clears what it filled in when another account is picked', () => {
    pick(GROWTH, SP500);
    form.get('account')!.setValue(GLOBAL);
    expect(form.value.benchmark).withContext('while loading').toBeNull();
    request(GLOBAL.id).flush({defaultBenchmarkId: 100008, defaultBenchmarkName: 'MSCI World'});
    expect(form.value.benchmark.id).toBe(100008);

    pick(GROWTH, {defaultBenchmarkId: null});
    expect(form.value.benchmark).toBeNull();
  });

  it('keeps the benchmark the user picked, also while the account loads', () => {
    pick(GROWTH, SP500);
    const own = {id: 100009, displayValue: 'S&P 500'};
    form.get('benchmark')!.setValue(own);
    pick(GLOBAL, {defaultBenchmarkId: 100008});
    expect(form.value.benchmark).toBe(own);

    form.get('benchmark')!.setValue(null);
    form.get('account')!.setValue(GROWTH);
    form.get('benchmark')!.setValue('msci');
    request(GROWTH.id).flush(SP500);
    expect(form.value.benchmark).toBe('msci');
  });

  it('leaves a cleared benchmark empty', () => {
    pick(GROWTH, SP500);
    form.get('benchmark')!.setValue(null);
    form.get('account')!.setValue(GROWTH);
    expect(form.value.benchmark).toBeNull();
  });

  it('ignores an answer for an account that is no longer picked, and a failed one', () => {
    form.get('account')!.setValue(GROWTH);
    const late = request(GROWTH.id);
    form.get('account')!.setValue('glob');
    expect(late.cancelled).toBeTrue();

    form.get('account')!.setValue(GLOBAL);
    request(GLOBAL.id).flush('down', {status: 500, statusText: 'Error'});
    expect(form.value.benchmark).toBeNull();
    pick(GROWTH, SP500);
    expect(form.value.benchmark.id).toBe(100009);
  });

  it('stops with the component', () => {
    injector.destroy();
    form.get('account')!.setValue(GROWTH);
    http.expectNone(() => true);
  });
});

describe('Report screens', () => {
  const screens: [string, Type<{ exportForm: FormGroup }>, boolean][] = [['Summary', PMAExportComponent, false],
    ['History', PmaHistoryComponent, false], ['Attribution', AttributionComponent, true], ['Dashboard', DashboardComponent, true]];

  for (const [name, screen, needsBenchmark] of screens) {
    it(`${name} ${needsBenchmark ? 'fills in the account\'s default benchmark' : 'stays without a benchmark unless the user picks one'}`, () => {
      TestBed.configureTestingModule({
        imports: [MineraCommonModule, HomeModule, StoreModule.forRoot({}), EffectsModule.forRoot([]), PmaModule],
        providers: [...apiTestingProviders, provideRouter([]), provideNoopAnimations()]
      });
      const form = TestBed.createComponent(screen).componentInstance.exportForm;
      const http = TestBed.inject(HttpTestingController);
      form.get('account')!.setValue(GROWTH);
      if (!needsBenchmark) {
        http.expectNone(r => r.url.endsWith('/api/accounts/100010'));
        expect(form.value.benchmark).toBeNull();
        expect(form.get('benchmark')!.valid).toBeTrue();
        return;
      }
      expect(form.get('benchmark')!.valid).toBeFalse();
      http.expectOne(r => r.url.endsWith('/api/accounts/100010')).flush(SP500);
      expect(form.value.benchmark).toEqual({id: 100009, displayValue: 'S&P 500'});
    });
  }
});
