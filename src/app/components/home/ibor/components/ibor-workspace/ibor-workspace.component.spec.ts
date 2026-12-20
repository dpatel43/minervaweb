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
import {IborEventPanelComponent} from '../ibor-event-panel/ibor-event-panel.component';
import {IBOR_WORKSPACE_URL, IborLinkService} from '../../../../../services/ibor-link.service';
import {TabService} from '../../../../../services/tabs/tab.service';
import {provideRouter} from '@angular/router';

describe('IborWorkspaceComponent', () => {
  let component: IborWorkspaceComponent;
  let fixture: ComponentFixture<IborWorkspaceComponent>;
  let find: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [IborWorkspaceComponent, IborGridComponent, IborEventPanelComponent],
      imports: [MineraCommonModule, HomeModule, MatTabsModule],
      providers: [...apiTestingProviders, provideNoopAnimations(), provideRouter([])]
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

  describe('opened from another screen', () => {
    let tabOpen: jasmine.Spy;

    beforeEach(() => {
      tabOpen = spyOn(TestBed.inject(TabService), 'open');
    });

    it('fills the filter bar with the link, retrieves, and filters the grids by its security', async () => {
      TestBed.inject(IborLinkService).open(
        {accountId: 100010, accountName: 'Growth Equity', startDate: '2025-01-01', endDate: '2025-01-31', securityId: 1001});
      fixture.detectChanges();
      await fixture.whenStable();

      expect(tabOpen).toHaveBeenCalledWith(IBOR_WORKSPACE_URL, 'IBOR Workspace');
      expect(component.form.value.account).toEqual({id: 100010, displayValue: 'Growth Equity'});
      expect(component.form.value.start).toEqual(new Date(2025, 0, 1));
      expect(component.form.value.end).toEqual(new Date(2025, 0, 31));
      expect(component.selection).toEqual(jasmine.objectContaining(
        {accountId: 100010, startDate: '2025-01-01', endDate: '2025-01-31', securityText: '1001'}));
      expect(find.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({securityText: '1001'}));
    });

    it('takes a link only once, and a tab created after the link still gets it', () => {
      const links = TestBed.inject(IborLinkService);
      links.open({accountId: 100010, startDate: '2026-03-02', endDate: '2026-03-02'});
      expect(component.selection?.securityText).toBeUndefined();
      expect(component.form.value.account).toEqual({id: 100010, displayValue: '100010'});

      links.open({accountId: 100009, startDate: '2026-03-02', endDate: '2026-03-02'});
      const later = TestBed.createComponent(IborWorkspaceComponent).componentInstance;
      expect(later.selection).toBeNull();
    });
  });
  it('opens a link on the tab it names', () => {
    TestBed.inject(IborLinkService).open({accountId: 400126, accountName: 'TT1A', startDate: '2026-11-10', endDate: '2026-11-10',
      tab: 'corporateActions'});
    expect(component.activeTab).toBe(2);
    expect(component.selection).toEqual(jasmine.objectContaining({accountId: 400126, startDate: '2026-11-10'}));
  });

  it('shows an account\'s legs of the open event in Transactions, on its ex-date', () => {
    component.onOpenEvent(100001);
    expect(component.openEventId).toBe(100001);
    component.onOpenLegs({
      event: {corporateActionId: 100001, eventId: 'CA1-SPIN-AAPL', exDate: '2026-11-10'} as never,
      account: {accountId: 400126, accountCode: 'TT1A', accountName: 'Txn Types 1a Test'} as never
    });
    expect(component.activeTab).toBe(1);
    expect(component.selection).toEqual({accountId: 400126, accountName: 'Txn Types 1a Test', startDate: '2026-11-10',
      endDate: '2026-11-10', corporateActionId: 100001, eventLabel: 'CA1-SPIN-AAPL'});
  });
});
