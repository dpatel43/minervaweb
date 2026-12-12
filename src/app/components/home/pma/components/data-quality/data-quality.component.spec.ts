/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {HomeModule} from '../../../home.module';
import {DataQualitySummary} from '../../data/data-quality';
import {RULE_VALUES} from '../../data/data-quality.spec';
import {DataQualityRuleService} from '../../services/data-quality-rule.service';
import {DataQualityService} from '../../services/data-quality.service';
import {DataQualityComponent} from './data-quality.component';
import {DqBreakAccountsComponent} from './dq-break-accounts/dq-break-accounts.component';
import {DqBreakPanelComponent} from './dq-break-panel/dq-break-panel.component';
import {DqBreaksComponent} from './dq-breaks/dq-breaks.component';
import {DqRunsComponent} from './dq-runs/dq-runs.component';
import {dqRun} from './dq-runs/dq-runs.component.spec';

describe('DataQualityComponent', () => {
  let component: DataQualityComponent;
  let fixture: ComponentFixture<DataQualityComponent>;
  let service: DataQualityService;
  let findSummary: jasmine.Spy;
  let findAccounts: jasmine.Spy;
  let recent: jasmine.Spy;

  const summary: DataQualitySummary = {
    frequency: 'DAILY', periodStart: '2026-10-30', asOfDate: '2026-10-30', open: 22, approved: 1, cleared: 3, accountsWithOpen: 2,
    rules: [
      {ruleId: 7, name: 'Daily security move 5%', level: 'SECURITY', active: true, open: 21, approved: 1, cleared: 3, accountsWithOpen: 2},
      {ruleId: 8, name: 'Daily total move 1%', level: 'TOTAL', active: true, open: 1, approved: 0, cleared: 0, accountsWithOpen: 1}
    ],
    lastRun: dqRun()
  };

  /** The screen retrieves once the runs card has reported, a microtask later */
  const create = async () => {
    fixture = TestBed.createComponent(DataQualityComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const query = () => component.query!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DataQualityComponent, DqRunsComponent, DqBreakAccountsComponent, DqBreaksComponent, DqBreakPanelComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    service = TestBed.inject(DataQualityService);
    spyOn(TestBed.inject(DataQualityRuleService), 'findValues').and.returnValue(of(RULE_VALUES));
    findSummary = spyOn(service, 'findSummary').and.returnValue(of(summary));
    spyOn(service, 'findTrend').and.returnValue(of([
      {date: '2026-10-29', open: 11, approved: 0, cleared: 0}, {date: '2026-10-30', open: 22, approved: 1, cleared: 3}]));
    findAccounts = spyOn(service, 'findBreakAccounts').and.returnValue(of({content: [
        {accountId: 200055, accountCode: 'GL050', accountName: 'International Equal Weight', open: 16, approved: 1, cleared: 3, rules: 1}],
      totalElements: 1} as any));
    spyOn(service, 'findBreaks').and.returnValue(of({content: [], totalElements: 0} as any));
    recent = spyOn(service, 'recentRuns').and.returnValue(of([
      dqRun({runId: 3, frequency: 'MONTHLY', periodStart: '2026-10-01', asOfDate: '2026-10-31'}), dqRun({runId: 2}), dqRun({runId: 1, asOfDate: '2026-10-29'})]));
  });

  it('opens on the latest finished check of the frequency and shows its figures', async () => {
    await create();

    expect(component.dateText).toBe('2026-10-30');
    expect(query()).toEqual({frequency: 'DAILY', date: '2026-10-30', ruleId: null, status: 'OPEN'});
    expect(findSummary).toHaveBeenCalledWith('DAILY', '2026-10-30');
    expect(findAccounts).toHaveBeenCalled();
    const tiles = [...fixture.nativeElement.querySelectorAll('.tile .tile-value')].map((t: HTMLElement) => t.textContent!.trim());
    expect(tiles.slice(0, 4)).toEqual(['22', '1', '3', '2']);
    expect(fixture.nativeElement.querySelectorAll('.rule-bar').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.trend-column').length).toBe(2);
  });

  it('opens on yesterday when nothing was checked yet', async () => {
    recent.and.returnValue(of([]));
    await create();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    expect(component.form.value.date.toDateString()).toBe(yesterday.toDateString());
    expect(component.query).not.toBeNull();
  });

  it('applies the rule and status filters at once, with the value just picked', async () => {
    await create();
    component.form.get('status')!.setValue('APPROVED');
    expect(query().status).toBe('APPROVED');

    component.pickRule(summary.rules[1]);
    expect(query().ruleId).toBe(8);
    fixture.detectChanges();
    expect(findAccounts.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({ruleId: 8, status: 'APPROVED'}));

    component.pickRule(summary.rules[1]);
    expect(query().ruleId).toBeNull();
    component.form.get('status')!.setValue('');
    expect(query().status).toBeNull();
  });

  it('waits for Retrieve for a new date, and widens the label to the month for Monthly', async () => {
    await create();
    component.form.patchValue({frequency: 'MONTHLY', date: new Date(2026, 9, 15)});
    expect(query().frequency).toBe('DAILY');
    expect(component.periodNote).toBe('The month of October 2026');

    component.onSubmit();

    expect(query()).toEqual(jasmine.objectContaining({frequency: 'MONTHLY', date: '2026-10-15'}));
    expect(component.shownLabel).toBe('Monthly · October 2026');
  });

  it('starts a check for the picked date and shows it', async () => {
    await create();
    const start = spyOn(service, 'startRun').and.returnValue(of(dqRun({runId: 9, status: 'QUEUED', asOfDate: '2026-10-28'})));
    component.form.patchValue({date: new Date(2026, 9, 28)});

    component.runCheck();

    expect(start).toHaveBeenCalledWith('DAILY', '2026-10-28');
    expect(query().date).toBe('2026-10-28');
    component.ngOnDestroy();
    fixture.destroy();
  });

  it('reloads when a run of what is shown ends, not for another date', async () => {
    await create();
    findSummary.calls.reset();

    component.onRunFinished(dqRun({asOfDate: '2026-10-29'}));
    expect(findSummary).not.toHaveBeenCalled();

    component.onRunFinished(dqRun());
    expect(findSummary).toHaveBeenCalledWith('DAILY', '2026-10-30');
  });

  it('drills into an account and back, keeping the filters', async () => {
    await create();
    (fixture.nativeElement.querySelector('tr.account-row') as HTMLElement).click();
    fixture.detectChanges();

    expect(component.account?.accountCode).toBe('GL050');
    expect(fixture.nativeElement.querySelector('.breadcrumb-nav').textContent).toContain('International Equal Weight');

    component.backToAccounts();
    fixture.detectChanges();
    expect(component.account).toBeNull();
    expect(query().status).toBe('OPEN');
  });

  it('shows a rule asked for by the Rules section, keeping the date', async () => {
    await create();
    component.showRule(8, 'DAILY');
    expect(query()).toEqual(jasmine.objectContaining({frequency: 'DAILY', date: '2026-10-30', ruleId: 8}));

    component.showRule(7, 'MONTHLY');
    expect(query()).toEqual(jasmine.objectContaining({frequency: 'MONTHLY', date: '2026-10-30', ruleId: 7}));
  });

  it('asks the workspace to open a rule from the rule card', async () => {
    await create();
    const edit = jasmine.createSpy('editRule');
    component.editRule.subscribe(edit);
    (fixture.nativeElement.querySelectorAll('.rule-edit')[1] as HTMLElement).click();
    expect(edit).toHaveBeenCalledWith(8);
  });
});
