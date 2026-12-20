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
import {IborLinkService} from '../../../../../../services/ibor-link.service';
import {HomeModule} from '../../../../home.module';
import {BreakAccount, DataQualityBreak} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DataQualityService} from '../../../services/data-quality.service';
import {DqBreakPanelComponent} from '../dq-break-panel/dq-break-panel.component';
import {DqBreaksComponent} from './dq-breaks.component';

export function dqBreak(overrides: Partial<DataQualityBreak> = {}): DataQualityBreak {
  return {
    breakId: 100338, ruleId: 7, ruleName: 'Daily security move 5%', level: 'SECURITY', frequency: 'DAILY', periodStart: '2026-10-30',
    breakDate: '2026-10-30', accountId: 200055, accountCode: 'GL050', accountName: 'International Equal Weight', securityId: 200041,
    securityName: 'Advantest', ticker: '6857.T', longShortCode: 'L', breakValueName: 'baseReturn', breakValue: -0.058428,
    condition: {any: [{value: 'baseReturn', op: '>', number: 0.05}, {value: 'baseReturn', op: '<', number: -0.05}]},
    rowValues: {baseReturn: -0.058428}, storedValues: {baseReturn: -0.058428, weight: 0.010336, beginMv: 29463415.13},
    status: 'OPEN', approvedValue: null, approvedBy: null, approvedAt: null, firstRunId: 1, lastRunId: 1,
    updatedAt: '2026-12-12T14:00:00Z', commentCount: 0, lastComment: null, ...overrides
  };
}

describe('DqBreaksComponent', () => {
  let component: DqBreaksComponent;
  let fixture: ComponentFixture<DqBreaksComponent>;
  let find: jasmine.Spy;
  let service: DataQualityService;

  const account: BreakAccount = {accountId: 200055, accountCode: 'GL050', accountName: 'International Equal Weight', open: 2, approved: 1,
    cleared: 0, rules: 1};
  const rows = [
    dqBreak(),
    dqBreak({breakId: 100339, securityId: 0, securityName: null, ticker: null, breakValue: 0.012, storedValues: {baseReturn: 0.013}}),
    dqBreak({breakId: 100340, status: 'APPROVED', approvedValue: -0.058428, approvedBy: 'suadmin'})
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqBreaksComponent, DqBreakPanelComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    service = TestBed.inject(DataQualityService);
    find = spyOn(service, 'findBreaks').and.returnValue(of({content: rows.map(r => ({...r})), totalElements: 3} as any));
    spyOn(service, 'findComments').and.returnValue(of([]));

    fixture = TestBed.createComponent(DqBreaksComponent);
    component = fixture.componentInstance;
    component.query = {frequency: 'DAILY', date: '2026-10-30', ruleId: 7, status: null};
    component.account = account;
    component.values = RULE_VALUES;
    component.ngOnChanges({query: {} as any});
    fixture.detectChanges();
  });

  it('loads the account\'s breaks with the dashboard\'s filters and the API\'s sort key', () => {
    expect(find).toHaveBeenCalledWith('DAILY', '2026-10-30', {accountId: 200055, ruleId: 7, status: null},
      {page: 0, size: 100, sort: '', direction: ''});

    component.onSort({active: 'value', direction: 'desc'});
    expect(find.calls.mostRecent().args[3]).toEqual({page: 0, size: 100, sort: 'breakValue', direction: 'desc'});
  });

  it('shows the total row, the value in its unit, and a value changed since the run', () => {
    expect(component.securityLabel(component.rows[1])).toBe('Account total');
    expect(component.formatValue(component.rows[0], component.rows[0].breakValue)).toBe('(5.8428%)');
    expect(component.changedSinceRun(component.rows[0])).toBeFalse();
    expect(component.changedSinceRun(component.rows[1])).toBeTrue();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Base return > 5% OR Base return < -5%');
    expect(text).toContain('Account total');
  });

  it('approves only the picked open breaks, with the comment, and reports what changed', () => {
    const approve = spyOn(service, 'approve').and.returnValue(of({changed: [100338], unchanged: [100339]}));
    const changed = jasmine.createSpy('changed');
    component.changed.subscribe(changed);
    component.toggleAll(true);
    expect(component.actionable('approve').map(r => r.breakId)).toEqual([100338, 100339]);
    expect(component.actionable('reopen').map(r => r.breakId)).toEqual([100340]);

    component.startAction('approve');
    component.confirmAction();
    expect(approve).not.toHaveBeenCalled();
    expect(component.actionCommentMissing).toBeTrue();

    component.actionComment.setValue(' Corporate action ');
    component.confirmAction();

    expect(approve).toHaveBeenCalledWith([100338, 100339], 'Corporate action');
    expect(component.actionNote).toBe('Approved 1 break; 1 left as it was (changed by someone else meanwhile)');
    expect(component.selected.size).toBe(0);
    expect(component.pendingAction).toBeNull();
    expect(changed).toHaveBeenCalled();
  });

  it('reopens approved breaks', () => {
    const reopen = spyOn(service, 'reopen').and.returnValue(of({changed: [100340], unchanged: []}));
    component.toggle(component.rows[2], true);
    component.startAction('reopen');
    component.actionComment.setValue('Price corrected');
    component.confirmAction();

    expect(reopen).toHaveBeenCalledWith([100340], 'Price corrected');
    expect(component.actionNote).toBe('Reopened 1 break');
  });

  it('opens a row\'s panel and counts a comment added there', () => {
    component.focus(component.rows[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-dq-break-panel')).not.toBeNull();

    component.onCommented({commentId: 1, breakId: 100338, action: 'COMMENT', text: 'Ticket 4411', createdBy: 'suadmin', createdAt: ''});
    expect(component.rows[0].commentCount).toBe(1);
    expect(component.rows[0].lastComment).toBe('Ticket 4411');

    component.focus(component.rows[0]);
    expect(component.focused).toBeNull();
  });

  it('opens IBOR Workspace on the account, the day and the security; a monthly break from the start of its month', () => {
    const open = spyOn(TestBed.inject(IborLinkService), 'open');
    component.openInIbor(component.rows[0], new Event('click'));
    expect(open).toHaveBeenCalledWith({accountId: 200055, accountName: 'International Equal Weight', startDate: '2026-10-30',
      endDate: '2026-10-30', securityId: 200041});

    component.openInIbor(dqBreak({frequency: 'MONTHLY', periodStart: '2026-10-01', breakDate: '2026-10-31', securityId: 0}), new Event('click'));
    expect(open.calls.mostRecent().args[0]).toEqual({accountId: 200055, accountName: 'International Equal Weight',
      startDate: '2026-10-01', endDate: '2026-10-31', securityId: undefined});
  });

  it('opens a corporate action imbalance on the Corporate Actions tab', () => {
    const open = spyOn(TestBed.inject(IborLinkService), 'open');
    component.openInIbor(dqBreak({securityId: 0, breakValueName: 'caImbalance', breakDate: '2026-11-10'}), new Event('click'));
    expect(open).toHaveBeenCalledWith({accountId: 200055, accountName: 'International Equal Weight', startDate: '2026-11-10',
      endDate: '2026-11-10', securityId: undefined, tab: 'corporateActions'});
  });
});
