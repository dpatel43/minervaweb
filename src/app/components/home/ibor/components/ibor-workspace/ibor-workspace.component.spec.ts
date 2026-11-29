/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {MatTabsModule} from '@angular/material/tabs';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {IborService} from '../../services/ibor.service';
import {IborGridComponent, IborRow} from '../ibor-grid/ibor-grid.component';
import {Page} from '../../../../../models/page';
import {IborWorkspaceComponent} from './ibor-workspace.component';

describe('IborWorkspaceComponent', () => {
  let component: IborWorkspaceComponent;
  let fixture: ComponentFixture<IborWorkspaceComponent>;
  let find: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [IborWorkspaceComponent, IborGridComponent],
      imports: [MineraCommonModule, HomeModule, MatTabsModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(IborService);
    find = spyOn(service, 'find').and.returnValue(of({content: [], totalElements: 0} as unknown as Page<IborRow>));
    spyOn(service, 'findTransactionTotals').and.returnValue(of([]));
    fixture = TestBed.createComponent(IborWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const fill = (start: Date, end: Date) => component.form.patchValue({
    account: {id: 100010, displayValue: 'Growth Equity'}, start, end
  });

  it('retrieves with every field empty, but not with dates out of order or an unpicked account', () => {
    component.onSubmit();
    expect(component.selection).toEqual({accountId: undefined, accountName: undefined, startDate: undefined, endDate: undefined});

    component.selection = null;
    fill(new Date(2026, 2, 31), new Date(2026, 2, 1));
    component.onSubmit();
    expect(component.selection).toBeNull();
    expect(component.check.error('end')).toBe('Before the start date');

    component.form.patchValue({account: 'growth', start: null, end: null});
    component.onSubmit();
    expect(component.selection).toBeNull();
    expect(component.check.error('account')).toBe('Pick one from the list');
  });

  it('retrieves with only a start date', () => {
    component.form.patchValue({start: new Date(2026, 10, 1)});
    component.onSubmit();
    expect(component.selection).toEqual({accountId: undefined, accountName: undefined, startDate: '2026-11-01', endDate: undefined});
  });

  it('retrieves the positions tab only, then transactions when that tab is opened', async () => {
    fill(new Date(2025, 10, 20), new Date(2026, 10, 20));
    component.onSubmit();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.selection).toEqual({accountId: 100010, accountName: 'Growth Equity', startDate: '2025-11-20', endDate: '2026-11-20'});
    expect(find.calls.allArgs().map(a => a[0])).toEqual(['positions']);

    component.activeTab = 1;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(find.calls.allArgs().map(a => a[0])).toEqual(['positions', 'transactions']);
  });
});
