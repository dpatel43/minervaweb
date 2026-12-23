/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {AlertService} from '../../../../services/alert.service';
import {SecurityDetail} from '../data/security';
import {SecurityClassification} from '../data/classification';
import {ClassificationService} from '../services/classification.service';
import {SecurityService} from '../services/security.service';
import {SecurityDetailComponent} from './security-detail.component';
import {ClassificationCodePickerComponent} from '../classifications/code-picker/code-picker.component';

describe('SecurityDetailComponent', () => {
  let component: SecurityDetailComponent;
  let fixture: ComponentFixture<SecurityDetailComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;
  let coupons: jasmine.Spy;

  const note: SecurityDetail = {
    securityId: 110001, ticker: 'UST_4.25_2034-11', securityName: 'US Treasury 4.25% 15 Nov 2034', securityTypeId: 4,
    sectorCode: null, countryId: 1, countryName: 'United States Of America', currencyId: 1, currencyName: 'US Dollar',
    active: true, lastModifiedDate: '2026-12-11T11:50:40',
    bond: {couponRate: 4.25, couponFrequency: 2, dayCount: 'ACT/ACT', issueDate: '2024-11-15', firstCouponDate: null,
      maturityDate: '2034-11-15'}
  };

  const gics: SecurityClassification = {
    schemeId: 1, schemeName: 'GICS', schemeActive: true, codeId: 30, code: '45301020', name: 'Semiconductors',
    levelName: 'GICS Sub-Industry', codeActive: true,
    ancestors: [{codeId: 3, code: '45', name: 'Information Technology'}, {codeId: 10, code: '4530', name: 'Semiconductors & Semiconductor Equipment'}]
  };
  const sicNone: SecurityClassification = {
    schemeId: 10, schemeName: 'SIC', schemeActive: true, codeId: null, code: null, name: null, levelName: null, codeActive: true,
    ancestors: []
  };
  const oldScheme: SecurityClassification = {...sicNone, schemeId: 11, schemeName: 'Old Sectors', schemeActive: false, codeId: 900,
    code: '9', name: 'Old'};

  const amd: SecurityDetail = {
    securityId: 103537, ticker: 'AMD', securityName: 'Advanced Micro Devices', securityTypeId: 1, sectorCode: '45',
    sectorName: 'Information Technology', countryId: 1, countryName: 'United States Of America', currencyId: 1,
    currencyName: 'US Dollar', active: true, createDate: '2026-11-23T02:54:03', lastModifiedDate: '2026-11-23T02:54:03',
    classifications: [gics, sicNone, oldScheme]
  };

  const create = (securityId: number) => {
    fixture = TestBed.createComponent(SecurityDetailComponent);
    component = fixture.componentInstance;
    component.securityId = securityId;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [SecurityDetailComponent, ClassificationCodePickerComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(SecurityService);
    find = spyOn(service, 'findSecurity').and.returnValue(of(amd));
    save = spyOn(service, 'saveSecurity').and.callFake((s: SecurityDetail) =>
      of({...s, securityId: s.securityId || 300001, countryName: 'United States Of America', currencyName: 'US Dollar',
        lastModifiedDate: '2026-11-30T09:00:00'}));
    spyOn(service, 'findSecurityTypes').and.returnValue(of([
      {securityTypeId: 1, alias: 'COM', name: 'Common Stock', editable: true},
      {securityTypeId: 4, alias: 'BOND', name: 'Bond', editable: true},
      {securityTypeId: 3, alias: 'CURRENCY', name: 'Currency', editable: false}]));
    coupons = spyOn(service, 'findCoupons').and.returnValue(of([
      {accrualStart: '2024-11-15', paymentDate: '2025-05-15', amount: 2.125},
      {accrualStart: '2034-05-15', paymentDate: '2034-11-15', amount: 2.125}]));
    spyOn(TestBed.inject(ClassificationService), 'findSchemes').and.returnValue(of([
      {schemeId: 10, alias: 'SIC', name: 'SIC', description: null, active: true, system: false, levelCount: 2, codeCount: 5, mappedSecurityCount: 0},
      {schemeId: 11, alias: 'OLD', name: 'Old Sectors', description: null, active: false, system: false, levelCount: 1, codeCount: 1,
        mappedSecurityCount: 1},
      {schemeId: 1, alias: 'GICS', name: 'GICS', description: null, active: true, system: true, levelCount: 4, codeCount: 273,
        mappedSecurityCount: 663}]));
  });

  it('starts a new security as an active Common Stock with no sector and an editable ticker', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(component.title).toBe('New security');
    expect(component.form.get('ticker')!.enabled).toBeTrue();
    expect(component.form.getRawValue()).toEqual(jasmine.objectContaining({securityTypeId: 1, country: null, active: true}));
    // every active scheme, GICS first, none mapped
    expect(component.mappings.map(m => m.schemeName)).toEqual(['GICS', 'SIC']);
    expect(component.form.getRawValue().classifications).toEqual({s1: null, s10: null});
    expect(component.typeOptions.map(t => t.name)).toEqual(['Common Stock', 'Bond']);
    expect(component.canSave).toBeFalse();
  });

  it('loads an existing security with its ticker read-only', () => {
    create(103537);

    expect(find).toHaveBeenCalledOnceWith(103537);
    expect(component.title).toBe('AMD · Advanced Micro Devices');
    expect(component.form.get('ticker')!.disabled).toBeTrue();
    expect(component.form.value.country).toEqual({id: 1, displayValue: 'United States Of America'});
    expect(component.form.getRawValue().classifications.s1.code).toBe('45301020');
    expect(component.form.get('classifications.s11')!.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('45 Information Technology › 4530 Semiconductors & Semiconductor Equipment');
    const id: HTMLInputElement = fixture.nativeElement.querySelector('#securityRecordId');
    expect(id.value).toBe('103537');
    expect(id.readOnly).toBeTrue();
  });

  it('does not save until the fields are valid, and says why', () => {
    create(0);
    component.form.patchValue({ticker: '.BAD', securityName: '', country: 'Uni'});
    component.form.markAsDirty();

    component.save();

    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('ticker')).toBe('Capitals, digits and . & _ -, up to 20');
    expect(component.check.error('securityName')).toBe('Required');
    expect(component.check.error('country')).toBe('Pick one from the list');
    expect(component.check.error('currency')).toBe('Required');
  });

  it('upper-cases the ticker as it is typed', () => {
    create(0);
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#ticker');
    input.value = '0700.hk';
    input.dispatchEvent(new Event('input'));

    expect(component.form.value.ticker).toBe('0700.HK');
  });

  it('creates the security, then shows it as saved with the ticker locked', () => {
    create(0);
    component.form.patchValue({ticker: 'NEWCO.L', securityName: ' New Co ', classifications: {s10: {codeId: 111, code: '20', name: 'Food',
        levelName: 'Major Group', active: true, ancestors: []}},
      country: {id: 1, displayValue: 'United States Of America'}, currency: {id: 1, displayValue: 'US Dollar'}});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({securityId: 0, ticker: 'NEWCO.L', securityName: 'New Co',
      securityTypeId: 1, sectorCode: null, countryId: 1, currencyId: 1, active: true, lastModifiedDate: null}));
    expect(save.calls.mostRecent().args[0].classifications.map((c: SecurityClassification) => [c.schemeId, c.codeId]))
      .toEqual([[1, null], [10, 111]]);
    expect(component.security?.securityId).toBe(300001);
    expect(component.form.get('ticker')!.disabled).toBeTrue();
    expect(component.savedNote).toBe('Security created');
  });

  it('sends a cleared code as none, leaves an inactive scheme out and notes the recalculation', () => {
    create(103537);
    expect(component.classificationsChanged).toBeFalse();
    component.form.get('classifications.s1')!.setValue(null);
    component.form.get('classifications')!.markAsDirty();
    component.form.markAsDirty();
    fixture.detectChanges();

    expect(component.classificationsChanged).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('keep the old grouping until');
    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({securityId: 103537, ticker: 'AMD',
      lastModifiedDate: '2026-11-23T02:54:03'}));
    expect(save.calls.mostRecent().args[0].classifications.map((c: SecurityClassification) => [c.schemeId, c.codeId]))
      .toEqual([[1, null], [10, null]]);
  });

  it('keeps the edits when the save is refused', () => {
    create(103537);
    component.form.patchValue({securityName: 'AMD Inc.'});
    component.form.markAsDirty();
    save.and.returnValue(throwError(() => new Error('changed by someone else')));

    component.save();

    expect(component.form.value.securityName).toBe('AMD Inc.');
    expect(component.form.dirty).toBeTrue();
    expect(component.saving).toBeFalse();
  });

  it('asks before going back with unsaved changes, clears the alert and tells the list whether anything was saved', () => {
    create(103537);
    const closed = spyOn(component.closed, 'emit');
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    const clear = spyOn(TestBed.inject(AlertService), 'clear');

    component.form.patchValue({securityName: 'Changed'});
    component.form.markAsDirty();
    component.back();
    expect(confirm).toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();

    component.save();
    component.back();
    expect(clear).toHaveBeenCalled();
    expect(closed).toHaveBeenCalledOnceWith(true);
  });

  it('shows the bond terms only for a bond, and checks them only then', () => {
    create(0);
    expect(component.isBond).toBeFalse();
    expect(fixture.nativeElement.querySelector('#couponRate')).toBeNull();
    expect(component.form.get('bond')!.disabled).toBeTrue();

    component.form.patchValue({securityTypeId: 4});
    fixture.detectChanges();

    expect(component.isBond).toBeTrue();
    expect(component.form.get('bond')!.enabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#couponRate')).not.toBeNull();
  });

  it('does not save a bond without its terms, or one that matures before it is issued', () => {
    create(0);
    component.form.patchValue({ticker: 'UST_X', securityName: 'Note', securityTypeId: 4,
      country: {id: 1, displayValue: 'United States Of America'}, currency: {id: 1, displayValue: 'US Dollar'}});
    component.form.markAsDirty();

    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('bond.couponRate')).toBe('Required');
    expect(component.check.error('bond.maturityDate')).toBe('Required');

    component.form.patchValue({bond: {couponRate: 4, issueDate: new Date(2030, 0, 15), maturityDate: new Date(2025, 0, 15)}});
    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.bondError).toBe('The maturity date must be after the issue date.');

    component.form.patchValue({bond: {couponRate: 4, couponFrequency: 0, issueDate: new Date(2025, 0, 15), maturityDate: new Date(2030, 0, 15)}});
    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.bondError).toContain('zero-coupon');
  });

  it('sends a bond with its terms as dates, and no terms for a stock', () => {
    create(0);
    component.form.patchValue({ticker: 'UST_Y', securityName: 'Note', securityTypeId: 4,
      country: {id: 1, displayValue: 'United States Of America'}, currency: {id: 1, displayValue: 'US Dollar'},
      bond: {couponRate: '4.25', couponFrequency: 2, issueDate: new Date(2024, 10, 15), maturityDate: new Date(2034, 10, 15)}});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({securityTypeId: 4, bond: {couponRate: 4.25,
      couponFrequency: 2, dayCount: 'ACT/ACT', issueDate: '2024-11-15', firstCouponDate: null, maturityDate: '2034-11-15'}}));

    save.calls.reset();
    component.form.patchValue({securityTypeId: 1, ticker: 'STOCK'});
    component.form.markAsDirty();
    component.save();
    expect(save.calls.mostRecent().args[0].bond).toBeNull();
  });

  it('loads a bond with its terms and lists its coupons', () => {
    find.and.returnValue(of(note));
    create(110001);

    expect(component.form.getRawValue().bond).toEqual(jasmine.objectContaining({couponRate: 4.25, couponFrequency: 2,
      issueDate: new Date(2024, 10, 15), maturityDate: new Date(2034, 10, 15), firstCouponDate: null}));
    expect(coupons).toHaveBeenCalledOnceWith(110001);
    expect(component.coupons.length).toBe(2);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('2 in all');
    expect(text).toContain('11/15/2034');
  });

  it('asks for no coupons for a stock', () => {
    create(103537);

    expect(coupons).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#couponRate')).toBeNull();
  });
});
