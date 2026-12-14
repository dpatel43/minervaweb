/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {Page} from '../../../../../models/page';
import {FirmAssets, GipsFirm, GipsJob, GipsNote} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsJobListComponent} from '../gips-job-list/gips-job-list.component';
import {GipsNotesComponent} from '../gips-notes/gips-notes.component';
import {GipsFirmComponent} from './gips-firm.component';

describe('GipsFirmComponent', () => {
  let component: GipsFirmComponent;
  let fixture: ComponentFixture<GipsFirmComponent>;
  let findFirm: jasmine.Spy;
  let save: jasmine.Spy;
  let submit: jasmine.Spy;

  const firm: GipsFirm = {
    name: 'Minerva Investments', definition: 'All accounts', claimsCompliance: false, verifiedFrom: null, verifiedTo: null, version: 2
  };
  const assets = (year: number, version = 1): FirmAssets => ({
    asOfDate: `${year}-12-31`, currency: 'USD', totalAssets: 1000, accounts: 1, accountsWithoutValue: 9, version, reason: null,
    createdBy: 'suadmin', createdAt: '2026-12-14T10:00:00Z', supersededAt: null
  });
  const create = () => {
    fixture = TestBed.createComponent(GipsFirmComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsFirmComponent, GipsJobListComponent, GipsNotesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    findFirm = spyOn(service, 'findFirm').and.returnValue(of(firm));
    save = spyOn(service, 'saveFirm').and.callFake((f: GipsFirm) => of({...f, version: 3}));
    submit = spyOn(service, 'submitFirmAssetsJob').and.returnValue(of({jobId: 9, status: 'DONE'} as GipsJob));
    spyOn(service, 'findNotes').and.returnValue(of({content: [], totalElements: 0} as unknown as Page<GipsNote>));
    spyOn(service, 'recentFirmJobs').and.returnValue(of([]));
    spyOn(service, 'findFirmAssets').and.returnValue(of([assets(2024), assets(2025)]));
  });

  it('shows the firm and its totals, the latest year first', () => {
    create();
    expect(component.form.value.name).toBe('Minerva Investments');
    expect(fixture.nativeElement.querySelector('#firmAssets tbody td').textContent).toBe('12/31/2025');
    expect(component.canSave).toBeFalse();
  });

  it('needs the firm saved before its totals can be calculated', () => {
    findFirm.and.returnValue(of({...firm, name: null, definition: null, version: null}));
    create();
    expect(fixture.nativeElement.querySelector('#firmMissing')).not.toBeNull();
    expect(component.canRun).toBeFalse();

    component.save();
    expect(save).not.toHaveBeenCalled();
    component.form.patchValue({name: ' Minerva ', definition: 'All'});
    component.save();
    expect(save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({name: 'Minerva', definition: 'All', version: null}));
    expect(component.canRun).toBeTrue();
  });

  it('claims compliance only when the user ticks it', () => {
    create();
    const box = fixture.nativeElement.querySelector('#firmClaims') as HTMLInputElement;
    expect(box.checked).toBeFalse();
    box.click();
    component.save();
    expect(save.calls.mostRecent().args[0].claimsCompliance).toBeTrue();
  });

  it('takes both verified dates or neither', () => {
    create();
    component.form.patchValue({start: new Date(2020, 0, 1)});
    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('end')).toBe('Required');

    component.form.patchValue({start: null});
    expect(component.form.valid).toBeTrue();
    component.form.patchValue({start: new Date(2020, 0, 1), end: new Date(2024, 11, 31)});
    component.save();
    expect(save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({verifiedFrom: '2020-01-01', verifiedTo: '2024-12-31', version: 2}));
  });

  it('calculates the last year that is over by default, and shows a refusal', () => {
    create();
    component.run();
    const year = new Date().getFullYear() - 1;
    expect(submit).toHaveBeenCalledOnceWith({startDate: `${year}-01-01`, endDate: `${year}-12-31`, reason: null});

    submit.and.returnValue(throwError(() => new Error('There is no 31 December')));
    component.run();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#gipsJobError').textContent).toContain('There is no 31 December');
  });
});
