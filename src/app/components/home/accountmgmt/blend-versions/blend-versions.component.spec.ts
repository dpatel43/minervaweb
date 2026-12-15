/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {Blend} from '../data/blend';
import {BlendService} from '../services/blend.service';
import {AccountService} from '../services/account.service';
import {BlendVersionsComponent} from './blend-versions.component';

describe('BlendVersionsComponent', () => {
  let component: BlendVersionsComponent;
  let fixture: ComponentFixture<BlendVersionsComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;

  const stored: Blend = {
    accountId: 400120, accountCode: 'BLEND_TEST', rebalanceFrequency: 'MONTHLY', lockedThrough: null, version: 1,
    updatedBy: 'suadmin', updatedAt: '2026-12-15T21:38:19Z',
    versions: [
      {blendVersionId: 1, startDate: '2025-11-20', endDate: '2026-02-28', locked: false, structure: [
          {indexAccountId: 100009, indexCode: 'SP500', indexName: 'S&P 500', weightPct: 60},
          {indexAccountId: 100008, indexCode: 'MSCI_WORLD', indexName: 'MSCI World', weightPct: 40}]},
      {blendVersionId: 2, startDate: '2026-03-01', endDate: null, locked: false, structure: [
          {indexAccountId: 100009, indexCode: 'SP500', indexName: 'S&P 500', weightPct: 70},
          {indexAccountId: 100008, indexCode: 'MSCI_WORLD', indexName: 'MSCI World', weightPct: 30}]}
    ]
  };

  const create = (accountId = 400120) => {
    fixture = TestBed.createComponent(BlendVersionsComponent);
    component = fixture.componentInstance;
    component.accountId = accountId;
    component.ngOnChanges({accountId: new SimpleChange(undefined, accountId, true)});
    fixture.detectChanges();
  };
  const el = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BlendVersionsComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(BlendService);
    find = spyOn(service, 'findBlend').and.returnValue(of(stored));
    save = spyOn(service, 'saveBlend').and.callFake((_: number, b: Blend) => of({...stored, ...b, version: 2}));
  });

  it('asks for the account to be saved first', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(el('#blendSaveFirst').textContent).toContain('Save the account as a Blended Benchmark first');
  });

  it('shows the versions newest first, each until the next one starts', () => {
    create();

    expect(find).toHaveBeenCalledOnceWith(400120);
    expect(component.form.controls.rebalanceFrequency.value).toBe('MONTHLY');
    const blocks = fixture.nativeElement.querySelectorAll('.blend-version');
    expect(blocks.length).toBe(2);
    expect(blocks[0].querySelector('.version-until').textContent).toContain('in force');
    expect(blocks[1].querySelector('.version-until').textContent).toContain('to 02/28/2026');
    expect(component.rows(component.versions.at(0)).at(0).value.weight).toBe('70');
    expect(blocks[0].querySelector('.total').textContent).toContain('100.0000');
    expect(component.canSave).toBeFalse();
  });

  it('starts an empty blend on Monthly with no versions', () => {
    find.and.returnValue(of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    create();

    expect(component.form.controls.rebalanceFrequency.value).toBe('MONTHLY');
    expect(el('#blendNoVersions')).not.toBeNull();
  });

  it('adds a version on top with the latest weights, and sends the whole definition oldest first', () => {
    create();
    component.addVersion();
    const added = component.versions.at(0);
    expect(component.rows(added).length).toBe(2);
    expect(component.rows(added).at(0).value).toEqual({index: {id: 100009, displayValue: 'SP500 · S&P 500'}, weight: '70'});

    added.patchValue({startDate: new Date(2026, 8, 1)});
    component.rows(added).at(0).patchValue({weight: '50'});
    component.rows(added).at(1).patchValue({weight: '50'});
    fixture.detectChanges();
    expect(component.endDate(component.versions.at(1))).toEqual(new Date(2026, 7, 31));
    component.save();

    expect(save).toHaveBeenCalledOnceWith(400120, {
      rebalanceFrequency: 'MONTHLY', version: 1, versions: [
        {startDate: '2025-11-20', structure: [{indexAccountId: 100009, weightPct: 60}, {indexAccountId: 100008, weightPct: 40}]},
        {startDate: '2026-03-01', structure: [{indexAccountId: 100009, weightPct: 70}, {indexAccountId: 100008, weightPct: 30}]},
        {startDate: '2026-09-01', structure: [{indexAccountId: 100009, weightPct: 50}, {indexAccountId: 100008, weightPct: 50}]}
      ]
    });
    fixture.detectChanges();
    expect(el('#blendSavedNote').textContent).toContain('Versions saved');
  });

  it("doesn't save until every open version's weights add up to 100, and says so", () => {
    create();
    component.rows(component.versions.at(0)).at(0).patchValue({weight: '60'});
    component.form.markAsDirty();
    fixture.detectChanges();

    expect(component.totalIsRight(component.versions.at(0))).toBeFalse();
    expect(fixture.nativeElement.querySelector('.blend-version .total').textContent).toContain('must be 100');
    component.save();
    expect(save).not.toHaveBeenCalled();
  });

  it('adds up four-decimal weights exactly', () => {
    create();
    const version = component.versions.at(0);
    component.addRow(version);
    component.rows(version).at(0).patchValue({weight: '33.3333'});
    component.rows(version).at(1).patchValue({weight: '33.3333'});
    component.rows(version).at(2).patchValue({weight: '33.3334'});

    expect(component.totalIsRight(version)).toBeTrue();
  });

  it('checks each row: an Index picked from the list, listed once, and a weight above 0 with at most 4 decimals', () => {
    create();
    const version = component.versions.at(0);
    component.addRow(version);
    const row = component.rows(version).at(2);
    row.patchValue({index: 'SP', weight: '0'});
    component.submitted = true;

    expect(component.error(row.get('index'))).toBe('Pick one from the list');
    expect(component.error(row.get('weight'))).toBe('More than 0, at most 100');
    row.patchValue({weight: '1.23456'});
    expect(component.error(row.get('weight'))).toBe('At most 4 decimals');
    row.patchValue({index: {id: 100009, displayValue: 'SP500 · S&P 500'}});
    expect(component.rows(version).hasError('sameIndex')).toBeTrue();
  });

  it('removes a version and a row', () => {
    create();
    component.removeRow(component.versions.at(0), 1);
    expect(component.rows(component.versions.at(0)).length).toBe(1);
    component.removeVersion(0);
    expect(component.versions.length).toBe(1);
    expect(component.canSave).toBeTrue();
  });

  it('locks the frequency and the versions with returns, and still sends them as loaded', () => {
    find.and.returnValue(of({...stored, lockedThrough: '2026-01-30', versions: [
        {...stored.versions[0], locked: true}, stored.versions[1]]}));
    create();

    expect(el('#blendLocked').textContent).toContain('Has returns up to 01/30/2026');
    expect(component.form.controls.rebalanceFrequency.disabled).toBeTrue();
    const blocks = fixture.nativeElement.querySelectorAll('.blend-version');
    expect(blocks[1].classList).toContain('locked');
    expect(blocks[1].textContent).toContain('Has returns');
    expect(blocks[1].textContent).not.toContain('Remove');
    expect(component.versions.at(1).disabled).toBeTrue();

    component.rows(component.versions.at(0)).at(0).patchValue({weight: '65'});
    component.rows(component.versions.at(0)).at(1).patchValue({weight: '35'});
    component.form.markAsDirty();
    component.save();
    const sent: Blend = save.calls.mostRecent().args[1];
    expect(sent.rebalanceFrequency).toBe('MONTHLY');
    expect(sent.versions.map(v => v.startDate)).toEqual(['2025-11-20', '2026-03-01']);
    expect(sent.versions[0].structure[0].weightPct).toBe(60);
  });

  it('offers plain Indexes only, never a blend nor itself', () => {
    const accounts = TestBed.inject(AccountService);
    const plain = spyOn(accounts, 'findPlainIndexes').and.returnValue(of([]));
    create();

    component.findIndexes('S').subscribe();

    expect(plain).toHaveBeenCalledOnceWith('S', 400120);
  });
});
