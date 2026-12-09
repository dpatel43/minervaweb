/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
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
  let findAccounts: jasmine.Spy;
  let changeAccounts: jasmine.Spy;
  let findProfiles: jasmine.Spy;

  const growthAccount = {accountId: 100010, accountCode: 'GROWTH', accountName: 'Growth Equity'};
  const page = (content: object[], totalElements = content.length) => of({content, totalElements} as any);

  const growth: ProfileDetail = {
    profileId: 100001, name: 'Growth by sector', description: 'Sector view', profileTypeCode: 'CLASSIFICATION',
    levelIds: [1, 4, 2], categoryFieldIds: [5, 6], securityFieldIds: [6, 7],
    accountCount: 1,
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
    findAccounts = spyOn(service, 'findProfileAccounts').and.returnValue(page([growthAccount]));
    findProfiles = spyOn(service, 'findProfiles').and.returnValue(page([
      {profileId: 100000, name: 'Account Security', profileTypeCode: 'DEFAULT', accountCount: 2123},
      {profileId: 100001, name: 'Country and GICS Sector', profileTypeCode: 'CLASSIFICATION', accountCount: 102}]));
    changeAccounts = spyOn(service, 'changeProfileAccounts').and.returnValue(of({added: 1, removed: 0, accountCount: 2}));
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

  it('creates a profile with its levels and fields, and asks for its accounts once it exists', () => {
    create(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#profileAccountPick')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Or create the profile first, then add its accounts here.');
    expect(findAccounts).not.toHaveBeenCalled();

    component.form.patchValue({name: ' Growth GICS ', description: 'By sector'});
    component.addLevel('4');
    component.setAllFields('categoryFieldIds', true);
    component.toggleField('securityFieldIds', 6, false);
    component.save();

    expect(save).toHaveBeenCalledOnceWith({
      profileId: 0, name: 'Growth GICS', description: 'By sector', profileTypeCode: 'CLASSIFICATION', levelIds: [1, 4, 2],
      categoryFieldIds: [5, 6, 7], securityFieldIds: [5], lastModifiedDate: null
    }, undefined);
    expect(component.savedNote).toBe('Profile created');
    expect(findAccounts).toHaveBeenCalledOnceWith(100002, '', 0, 25);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#profileAccountPick')).toBeTruthy();
  });

  it("copies another profile's accounts into a new one when it is created", () => {
    create(0);
    expect(findProfiles).toHaveBeenCalledOnceWith({}, {page: 0, size: 1000, sort: 'name', direction: 'asc'});
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#copyAccountsFrom');
    expect(Array.from(select.options).map(o => o.textContent!.trim().replace(/\s+/g, ' '))).toEqual([
      'None: add accounts after saving', 'Account Security (2,123 accounts)', 'Country and GICS Sector (102 accounts)']);

    component.copyFrom.setValue(100001);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#copyAccountsNote').textContent.replace(/\s+/g, ' '))
      .toContain('The 102 accounts of Country and GICS Sector are copied when you save.');

    save.and.callFake((p: ProfileDetail) => of({...p, profileId: 100002, accountCount: 102, lastModifiedDate: '2026-12-09T11:00:00'}));
    component.form.patchValue({name: 'Copy', description: 'Copied accounts'});
    component.form.markAsDirty();
    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({profileId: 0, name: 'Copy'}), 100001);
    expect(component.savedNote).toBe('Profile created with 102 accounts from Country and GICS Sector');
    expect(component.accountCount).toBe(102);
    expect(findAccounts).toHaveBeenCalledOnceWith(100002, '', 0, 25);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#copyAccountsFrom')).toBeNull();
  });

  it('does not offer a copy when editing an existing profile', () => {
    create(100001);
    expect(findProfiles).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#copyAccountsFrom')).toBeNull();
  });

  it('sends the loaded last-modified time back with an update, and no accounts', () => {
    create(100001);
    component.form.patchValue({name: 'Renamed'});
    component.form.markAsDirty();
    component.save();

    const sent = save.calls.mostRecent().args[0];
    expect(sent).toEqual(jasmine.objectContaining({profileId: 100001, name: 'Renamed', lastModifiedDate: '2026-11-30T10:15:00'}));
    expect(sent.accounts).toBeUndefined();
    expect(component.savedNote).toBe('Changes saved');
  });

  it("shows one page of the profile's accounts and the profile's count", () => {
    findAccounts.and.returnValue(page([growthAccount], 1234));
    create(100001, {...growth, accountCount: 1234});
    fixture.detectChanges();

    expect(findAccounts).toHaveBeenCalledOnceWith(100001, '', 0, 25);
    expect(fixture.nativeElement.textContent).toContain('Accounts (1,234)');
    const rows = fixture.nativeElement.querySelectorAll('.account-table tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('GROWTH');
    expect(fixture.nativeElement.querySelector('mat-paginator')).toBeTruthy();

    component.onAccountPage({pageIndex: 3, pageSize: 25, length: 1234} as any);
    expect(findAccounts).toHaveBeenCalledWith(100001, '', 3, 25);
    component.onAccountPage({pageIndex: 3, pageSize: 100, length: 1234} as any);
    expect(findAccounts).toHaveBeenCalledWith(100001, '', 0, 100);
  });

  it('filters the accounts from the first page once typing pauses', fakeAsync(() => {
    create(100001);
    component.accountPageIndex = 2;
    component.accountFilter.setValue('gro');
    tick(100);
    component.accountFilter.setValue('grow');
    tick(300);

    expect(findAccounts.calls.count()).toBe(2);
    expect(findAccounts).toHaveBeenCalledWith(100001, 'grow', 0, 25);
  }));

  it('adds a picked account at once, apart from the Save button, and reloads the page and count', () => {
    create(100001);
    component.accountPick.setValue({id: 100011, displayValue: 'Value Equity'});

    expect(changeAccounts).toHaveBeenCalledOnceWith(100001, {add: [100011]});
    expect(save).not.toHaveBeenCalled();
    expect(component.form.dirty).toBeFalse();
    expect(component.accountCount).toBe(2);
    expect(component.accountNote).toBe('Added Value Equity');
    expect(component.accountPick.value).toBeNull();
    expect(findAccounts.calls.count()).toBe(2);
  });

  it('says so when a picked account is already on the profile', () => {
    changeAccounts.and.returnValue(of({added: 0, removed: 0, accountCount: 1}));
    create(100001);
    component.accountPick.setValue({id: 100010, displayValue: 'Growth Equity'});
    expect(component.accountNote).toBe('Already on this profile');
  });

  it("removes an account at once, going back a page when it was the page's last row", () => {
    changeAccounts.and.returnValue(of({added: 0, removed: 1, accountCount: 25}));
    create(100001);
    component.accountPageIndex = 1;
    component.removeAccount(growthAccount);

    expect(changeAccounts).toHaveBeenCalledOnceWith(100001, {remove: [100010]});
    expect(component.accountNote).toBe('Removed GROWTH · Growth Equity');
    expect(findAccounts).toHaveBeenCalledWith(100001, '', 0, 25);
    expect(component.accountCount).toBe(25);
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
