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
import {ProfileRow} from '../../../data/profile';
import {ProfileService} from '../../../services/profile.service';
import {ProfileListComponent} from './profile-list.component';

describe('ProfileListComponent', () => {
  let component: ProfileListComponent;
  let fixture: ComponentFixture<ProfileListComponent>;
  let find: jasmine.Spy;

  const rows: ProfileRow[] = [
    {profileId: 1, name: 'Account Security', description: 'Account & Security', profileTypeCode: 'DEFAULT', systemRecord: true,
      levels: ['ACCOUNT', 'SECURITY'], accountCount: 33, fieldCount: 5, lastModifiedDate: '2026-11-23T01:06:57'},
    {profileId: 100001, name: 'Growth by sector', description: 'Sector view', profileTypeCode: 'CLASSIFICATION', systemRecord: false,
      levels: ['ACCOUNT', 'GICS', 'COUNTRY', 'SECURITY'], accountCount: 1, fieldCount: 8, lastModifiedDate: '2026-11-30T10:15:00'}
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ProfileListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(ProfileService);
    find = spyOn(service, 'findProfiles').and.returnValue(of({content: rows, totalElements: 2} as any));
    spyOn(service, 'findClassifications').and.returnValue(of([
      {classificationId: 1, alias: 'ACCOUNT', name: 'Account'}, {classificationId: 3, alias: 'COUNTRY', name: 'Country'},
      {classificationId: 4, alias: 'GICS', name: 'Gics'}, {classificationId: 2, alias: 'SECURITY', name: 'Security'}]));
    fixture = TestBed.createComponent(ProfileListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads every profile, sorted by the API, and shows their levels, type and a lock on the System profile', () => {
    expect(find).toHaveBeenCalledOnceWith({}, {page: 0, size: 100, sort: '', direction: ''});
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('1–2 of 2 profiles');
    expect(text).toContain('Account › GICS sector › Country › Security');
    expect(text).toContain('Classification');
    expect(fixture.nativeElement.querySelectorAll('td.lock-col .bi-lock-fill').length).toBe(1);
  });

  it('searches by text and type, and notes the filters', () => {
    component.form.setValue({text: ' growth ', profileTypeCode: 'CLASSIFICATION'});
    component.onSubmit();

    expect(find).toHaveBeenCalledWith({text: 'growth', profileTypeCode: 'CLASSIFICATION'}, jasmine.objectContaining({page: 0}));
    expect(component.filterNotes).toEqual(['Name, description or ID contains "growth"', 'Type Classification']);
  });

  it('opens the row that is clicked', () => {
    const opened: number[] = [];
    component.open.subscribe((id: number) => opened.push(id));
    (fixture.nativeElement.querySelectorAll('tr.profile-row')[1] as HTMLElement).click();
    expect(opened).toEqual([100001]);
  });

  it('exports the levels and type as text', () => {
    const exported = component.buildExport(rows, false);
    expect(exported.rows[0].values['levels']).toBe('Account › Security');
    expect(exported.rows[0].values['profileTypeCode']).toBe('Default');
  });
});
