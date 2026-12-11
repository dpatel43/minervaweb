/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {Page} from '../../../../models/page';
import {SecurityRow} from '../data/security';
import {SecurityService} from '../services/security.service';
import {SecurityListComponent} from './security-list.component';

describe('SecurityListComponent', () => {
  let component: SecurityListComponent;
  let fixture: ComponentFixture<SecurityListComponent>;
  let find: jasmine.Spy;

  const row: SecurityRow = {
    securityId: 103537, ticker: 'AMD', securityName: 'Advanced Micro Devices', securityTypeId: 1, securityTypeName: 'Common Stock',
    sectorCode: '45', sectorName: 'Information Technology', countryId: 1, countryName: 'United States Of America', currencyId: 1,
    currencyCode: 'USD', currencyName: 'US Dollar', active: true, lastModifiedDate: '2026-11-23T02:54:03'
  };
  const page = (content: SecurityRow[], totalElements: number): Page<SecurityRow> =>
    ({content, totalElements, totalPages: Math.ceil(totalElements / 100), size: 100} as Page<SecurityRow>);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [SecurityListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(SecurityService);
    find = spyOn(service, 'findSecurities').and.returnValue(of(page([row, {...row, securityId: 9, sectorCode: null, sectorName: null}], 2190)));
    spyOn(service, 'findSecurityTypes').and.returnValue(of([{securityTypeId: 1, alias: 'COM', name: 'Common Stock', editable: true}]));
    spyOn(service, 'findSectors').and.returnValue(of([{code: '45', name: 'Information Technology'}]));
    fixture = TestBed.createComponent(SecurityListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists active securities as soon as it opens, sorted by the API default', () => {
    expect(find).toHaveBeenCalledOnceWith({status: 'active'}, {page: 0, size: 100, sort: '', direction: ''});
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Advanced Micro Devices');
    expect(text).toContain('Information Technology');
    expect(text).toContain('1–2 of 2,190 securities');
    expect(text).toContain('–');
  });

  it('retrieves with the filter bar from the first page', () => {
    component.pageIndex = 3;
    component.form.patchValue({text: ' micro ', securityTypeId: '1', sectorCode: '45', country: {id: 1, displayValue: 'United States Of America'},
      status: 'all'});

    component.onSubmit();

    expect(find).toHaveBeenCalledWith(
      {text: 'micro', securityTypeId: 1, sectorCode: '45', countryId: 1, currencyId: undefined, status: 'all'},
      {page: 0, size: 100, sort: '', direction: ''});
    expect(component.filterNotes).toEqual(['Name, ticker or ID contains "micro"', 'Type Common Stock',
      'GICS sector Information Technology', 'Country United States Of America']);
  });

  it('does not retrieve while a country is typed but not picked', () => {
    find.calls.reset();
    component.form.patchValue({country: 'Uni'});

    component.onSubmit();

    expect(find).not.toHaveBeenCalled();
  });

  it('sorts and pages on the server, keeping the search', () => {
    component.form.patchValue({sectorCode: '45'});
    component.onSubmit();
    component.onSort({active: 'ticker', direction: 'asc'});
    component.onPage({pageIndex: 2, pageSize: 100, length: 2190});

    expect(find.calls.mostRecent().args).toEqual([jasmine.objectContaining({sectorCode: '45'}), {page: 2, size: 100, sort: 'ticker', direction: 'asc'}]);
  });

  it('opens a clicked row and starts a new security from the toolbar', () => {
    const open = spyOn(component.open, 'emit');
    const create = spyOn(component.create, 'emit');

    (fixture.nativeElement.querySelector('tr.security-row') as HTMLElement).click();
    ([...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[])
      .find(b => b.textContent!.includes('New security'))!.click();

    expect(open).toHaveBeenCalledOnceWith(103537);
    expect(create).toHaveBeenCalled();
  });

  it('says what matched nothing', () => {
    find.and.returnValue(of(page([], 0)));
    component.form.patchValue({text: 'zzz'});
    component.onSubmit();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No securities match: Name, ticker or ID contains "zzz", Active only.');
  });

  it('exports status as text and the filters as details', () => {
    const table = component.buildExport([row, {...row, active: false}], false);

    expect(table.details[0]).toEqual(['Filters', 'Active only']);
    expect(table.rows.map(r => r.values['active'])).toEqual(['Active', 'Inactive']);
    expect(table.rows[0].values['ticker']).toBe('AMD');
  });
});
