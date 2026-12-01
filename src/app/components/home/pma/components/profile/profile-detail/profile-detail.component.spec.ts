/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {HomeModule} from '../../../../home.module';
import {ProfileDetail} from '../../../data/profile';
import {ProfileService} from '../../../services/profile.service';
import {ProfileDetailComponent} from './profile-detail.component';

describe('ProfileDetailComponent', () => {
  let component: ProfileDetailComponent;
  let fixture: ComponentFixture<ProfileDetailComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;

  const growth: ProfileDetail = {
    profileId: 100001, name: 'Growth by sector', description: 'Sector view', profileTypeCode: 'CLASSIFICATION',
    levelIds: [1, 4, 2], categoryFieldIds: [5, 6], securityFieldIds: [6, 7],
    accounts: [{accountId: 100010, accountCode: 'GROWTH', accountName: 'Growth Equity'}],
    systemRecord: false, hasResults: false, createDate: '2026-11-30T10:15:00', lastModifiedDate: '2026-11-30T10:15:00'
  };

  const create = (profileId: number, profile: ProfileDetail = growth) => {
    find.and.returnValue(of(profile));
    fixture = TestBed.createComponent(ProfileDetailComponent);
    component = fixture.componentInstance;
    component.profileId = profileId;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ProfileDetailComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(ProfileService);
    find = spyOn(service, 'findProfile');
    save = spyOn(service, 'saveProfile').and.callFake((p: ProfileDetail) =>
      of({...p, profileId: p.profileId || 100002, systemRecord: false, hasResults: false, lastModifiedDate: '2026-11-30T11:00:00'}));
    spyOn(service, 'findClassifications').and.returnValue(of([
      {classificationId: 1, alias: 'ACCOUNT', name: 'Account'}, {classificationId: 3, alias: 'COUNTRY', name: 'Country'},
      {classificationId: 4, alias: 'GICS', name: 'Gics'}, {classificationId: 2, alias: 'SECURITY', name: 'Security'}]));
    spyOn(service, 'findFields').and.returnValue(of([
      {fieldId: 5, name: 'BaseTotalRor', fieldType: 'CALCULATED', standard: true, required: true, persisted: true},
      {fieldId: 6, name: 'CompositeEndMV', fieldType: 'COMPOSITE', standard: true, required: false, persisted: true},
      {fieldId: 7, name: 'BaseContribution', fieldType: 'CALCULATED', standard: false, required: false, persisted: true},
      {fieldId: 8, name: 'BaseTotalCtr', fieldType: 'CALCULATED', standard: false, required: false, persisted: false}]));
  });

  it('starts a new profile as Account > Security with the standard fields and nothing to save yet', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(component.title).toBe('New profile');
    expect(component.levelIds).toEqual([1, 2]);
    expect(component.form.value.categoryFieldIds).toEqual([5, 6]);
    expect(component.form.value.securityFieldIds).toEqual([5, 6]);
    expect(component.addableLevels.map(c => c.alias)).toEqual(['COUNTRY', 'GICS']);
    expect(component.canSave).toBeFalse();
  });

  it('adds, orders and removes middle levels between Account and Security', () => {
    create(0);
    component.addLevel('4');
    component.addLevel('3');
    expect(component.levelIds).toEqual([1, 4, 3, 2]);

    component.moveLevel(1, -1);
    expect(component.levelIds).toEqual([1, 3, 4, 2]);

    component.removeLevel(0);
    expect(component.levelIds).toEqual([1, 4, 2]);
    expect(component.form.dirty).toBeTrue();
  });

  it('needs a name and a description before it saves', () => {
    create(0);
    component.form.markAsDirty();
    component.save();

    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('name')).toBe('Required');
    expect(component.check.error('description')).toBe('Required');
  });

  it('keeps the required fields when the others are cleared, and their boxes are locked', () => {
    create(0);
    component.setAllFields('securityFieldIds', false);
    expect(component.form.value.securityFieldIds).toEqual([5]);

    component.form.patchValue({securityFieldIds: []});
    component.check.submit();
    expect(component.check.error('securityFieldIds')).toBe('Pick at least one field');

    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('input[aria-label="BaseTotalRor on security rows"]') as HTMLInputElement;
    expect(box.disabled).toBeTrue();
  });

  it('creates a profile with its levels, fields and accounts', () => {
    create(0);
    component.form.patchValue({name: ' Growth GICS ', description: 'By sector'});
    component.addLevel('4');
    component.setAllFields('categoryFieldIds', true);
    component.toggleField('securityFieldIds', 6, false);
    component.accountPick.setValue({id: 100010, displayValue: 'Growth Equity'});
    component.save();

    expect(save).toHaveBeenCalledOnceWith({
      profileId: 0, name: 'Growth GICS', description: 'By sector', profileTypeCode: 'CLASSIFICATION', levelIds: [1, 4, 2],
      categoryFieldIds: [5, 6, 7], securityFieldIds: [5], accounts: [{accountId: 100010}], lastModifiedDate: null
    });
    expect(component.savedNote).toBe('Profile created');
    expect(component.accountPick.value).toBeNull();
  });

  it('sends the loaded last-modified time back with an update', () => {
    create(100001);
    component.removeAccount(100010);
    component.save();

    expect(save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      profileId: 100001, accounts: [], lastModifiedDate: '2026-11-30T10:15:00'}));
    expect(component.savedNote).toBe('Changes saved');
  });

  it('locks the levels once results are stored', () => {
    create(100001, {...growth, hasResults: true});

    expect(component.levelsLocked).toBeTrue();
    expect(component.setupLocked).toBeFalse();
    expect(fixture.nativeElement.querySelector('#addLevel')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Results are stored for this profile');
  });

  it('lists no unstored field on a new profile, and All leaves it out', () => {
    create(0);
    fixture.detectChanges();

    expect(component.shownFields.map(f => f.fieldId)).toEqual([5, 6, 7]);
    component.setAllFields('securityFieldIds', true);
    expect(component.form.value.securityFieldIds).toEqual([5, 6, 7]);
    expect(fixture.nativeElement.textContent).not.toContain('Not stored');
  });

  it('shows an unstored field the profile maps, lets it only be unticked, and saves once it is', () => {
    create(100001, {...growth, securityFieldIds: [5, 6, 8]});
    fixture.detectChanges();

    expect(component.shownFields.map(f => f.fieldId)).toEqual([5, 6, 7, 8]);
    expect(component.unstoredFieldNames).toEqual(['BaseTotalCtr']);
    expect(fixture.nativeElement.querySelector('#unstoredFields').textContent).toContain("BaseTotalCtr isn't stored");
    const onSecurities = fixture.nativeElement.querySelector('input[aria-label="BaseTotalCtr on security rows"]') as HTMLInputElement;
    const onCategories = fixture.nativeElement.querySelector('input[aria-label="BaseTotalCtr on category rows"]') as HTMLInputElement;
    expect(onSecurities.disabled).toBeFalse();
    expect(onCategories.disabled).toBeTrue();

    component.form.markAsDirty();
    component.save();
    expect(save).not.toHaveBeenCalled();

    component.toggleField('securityFieldIds', 8, false);
    fixture.detectChanges();
    expect(component.shownFields.map(f => f.fieldId)).toEqual([5, 6, 7]);
    expect(fixture.nativeElement.querySelector('#unstoredFields')).toBeNull();
    component.save();
    expect(save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({securityFieldIds: [5, 6]}));
  });

  it('lets a system profile change only its accounts', () => {
    create(1, {...growth, profileId: 1, name: 'Account Security', systemRecord: true, levelIds: [1, 2]});

    expect(component.form.get('name')!.disabled).toBeTrue();
    expect(component.form.get('profileTypeCode')!.disabled).toBeTrue();
    const boxes = fixture.nativeElement.querySelectorAll('.field-table input[type=checkbox]') as NodeListOf<HTMLInputElement>;
    expect(Array.from(boxes).every(b => b.disabled)).toBeTrue();
    expect(fixture.nativeElement.querySelector('#profileAccountPick')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('only its accounts can change');
  });
});
