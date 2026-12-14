/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {CompositeSettings} from '../data/composite';
import {CompositeService} from '../services/composite.service';
import {CompositeSettingsComponent} from './composite-settings.component';

describe('CompositeSettingsComponent', () => {
  let component: CompositeSettingsComponent;
  let fixture: ComponentFixture<CompositeSettingsComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;

  const stored: CompositeSettings = {
    creationDate: '2022-01-15', description: 'US large cap growth', minAssets: 5000000, cashFlowLimitPct: 10,
    benchmarkDescription: null, feeSchedule: '0.75%', noBenchmarkReason: null, examinedFrom: null, examinedTo: null, version: 3, membersFrom: '2022-01-01', membersTo: '2025-12-31',
    updatedBy: 'suadmin', updatedAt: '2026-12-14T15:00:00Z'
  };
  const never: CompositeSettings = {
    creationDate: null, description: null, minAssets: null, cashFlowLimitPct: null, benchmarkDescription: null, feeSchedule: null,
    noBenchmarkReason: null, examinedFrom: null, examinedTo: null, version: null
  };

  const create = () => {
    fixture = TestBed.createComponent(CompositeSettingsComponent);
    component = fixture.componentInstance;
    component.accountId = 400101;
    component.ngOnChanges({accountId: new SimpleChange(undefined, 400101, true)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CompositeSettingsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(CompositeService);
    find = spyOn(service, 'findSettings').and.returnValue(of(stored));
    save = spyOn(service, 'saveSettings').and.callFake((_: number, s: CompositeSettings) => of({...s, version: 4}));
  });

  it('shows the stored settings and the months they are built for', () => {
    create();

    expect(find).toHaveBeenCalledOnceWith(400101);
    expect(component.form.value.minAssets).toBe('5,000,000');
    expect(fixture.nativeElement.querySelector('#settingsMissing')).toBeNull();
    expect(fixture.nativeElement.querySelector('#settingsRecalculate').textContent).toContain('01/01/2022');
    expect(component.canSave).toBeFalse();
  });

  it('says no job can run until they are saved, and creates them without a version', () => {
    find.and.returnValue(of(never));
    create();
    expect(fixture.nativeElement.querySelector('#settingsMissing')).not.toBeNull();

    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('creationDate')).toBe('Required');
    expect(component.check.error('description')).toBe('Required');

    component.form.patchValue({creationDate: new Date(2022, 0, 15), description: ' Growth ', minAssets: '5,000,000'});
    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();

    expect(save).toHaveBeenCalledOnceWith(400101, {
      creationDate: '2022-01-15', description: 'Growth', minAssets: 5000000, cashFlowLimitPct: null, benchmarkDescription: null,
      feeSchedule: null, noBenchmarkReason: null, examinedFrom: null, examinedTo: null, version: null
    });
    expect(fixture.nativeElement.querySelector('#settingsMissing')).toBeNull();
    expect(fixture.nativeElement.querySelector('#settingsNote').textContent).toContain('Settings saved');
    expect(component.dirty).toBeFalse();
  });

  it('refuses numbers that are not ones, and limits out of range', () => {
    create();
    component.form.patchValue({minAssets: '0', cashFlowLimitPct: '0,75'});
    component.save();

    expect(save).not.toHaveBeenCalled();
    expect(component.numberError('minAssets')).toBe('More than 0, at most 13 digits');
    expect(component.numberError('cashFlowLimitPct')).toBe('Enter a number');

    component.form.patchValue({minAssets: '', cashFlowLimitPct: '100.5'});
    expect(component.numberError('minAssets')).toBeNull();
    expect(component.numberError('cashFlowLimitPct')).toBe('More than 0%, at most 100%');
  });

  it('takes both examined dates or neither', () => {
    create();
    component.form.patchValue({start: new Date(2024, 0, 1)});
    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('end')).toBe('Required');

    component.form.patchValue({end: new Date(2025, 11, 31), noBenchmarkReason: ' Nothing fits. '});
    component.save();
    expect(save.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({examinedFrom: '2024-01-01', examinedTo: '2025-12-31', noBenchmarkReason: 'Nothing fits.'}));
  });

  it('sends the loaded version, and keeps the edits when the API refuses', () => {
    create();
    save.and.returnValue(throwError(() => new Error('changed by someone else')));
    component.form.patchValue({cashFlowLimitPct: '20'});
    component.form.markAsDirty();
    component.save();

    expect(save.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({cashFlowLimitPct: 20, version: 3}));
    expect(component.form.value.cashFlowLimitPct).toBe('20');
    expect(component.canSave).toBeTrue();
  });

  it('shows no form when the settings could not be loaded', () => {
    find.and.returnValue(throwError(() => new Error('down')));
    create();

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain("couldn't be loaded");
  });
});
