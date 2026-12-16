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
import {DataQualityRule} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DataQualityRuleService} from '../../../services/data-quality-rule.service';
import {DataQualityService} from '../../../services/data-quality.service';
import {ProfileService} from '../../../services/profile.service';
import {DqConditionGroupComponent} from '../../dq-rules/dq-condition-group/dq-condition-group.component';
import {DqRuleDetailComponent} from '../../dq-rules/dq-rule-detail/dq-rule-detail.component';
import {DqRuleListComponent} from '../../dq-rules/dq-rule-list/dq-rule-list.component';
import {DqRulesComponent} from '../../dq-rules/dq-rules.component';
import {DataQualityComponent} from '../data-quality.component';
import {DqBreakAccountsComponent} from '../dq-break-accounts/dq-break-accounts.component';
import {DqBreakPanelComponent} from '../dq-break-panel/dq-break-panel.component';
import {DqBreaksComponent} from '../dq-breaks/dq-breaks.component';
import {DqRunsComponent} from '../dq-runs/dq-runs.component';
import {dqRun} from '../dq-runs/dq-runs.component.spec';
import {DqWorkspaceComponent, RAIL_COLLAPSED_KEY} from './dq-workspace.component';

describe('DqWorkspaceComponent', () => {
  let component: DqWorkspaceComponent;
  let fixture: ComponentFixture<DqWorkspaceComponent>;
  let findSummary: jasmine.Spy;
  let findRule: jasmine.Spy;

  const rule: DataQualityRule = {
    ruleId: 8, name: 'Monthly big mover', description: null, level: 'SECURITY', frequency: 'MONTHLY', profileId: null, profileName: null,
    excludeCash: true, condition: {value: 'baseReturn', op: '>', number: 0.2}, breakValue: 'baseReturn', active: true,
    createdBy: 'suadmin', createdAt: '', updatedBy: 'suadmin', updatedAt: '', version: 0
  } as DataQualityRule;

  const element = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const shown = (selector: string): boolean => {
    const host = element(selector);
    return !!host && !host.closest('[hidden]');
  };
  const overview = (): DataQualityComponent => fixture.debugElement.query(e => e.componentInstance instanceof DataQualityComponent)
    .componentInstance;

  beforeEach(async () => {
    localStorage.removeItem(RAIL_COLLAPSED_KEY);
    await TestBed.configureTestingModule({
      declarations: [DqWorkspaceComponent, DataQualityComponent, DqRunsComponent, DqBreakAccountsComponent, DqBreaksComponent,
        DqBreakPanelComponent, DqRulesComponent, DqRuleListComponent, DqRuleDetailComponent, DqConditionGroupComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(DataQualityService);
    findSummary = spyOn(service, 'findSummary').and.returnValue(of({frequency: 'DAILY', periodStart: '2026-10-30', asOfDate: '2026-10-30',
      open: 0, approved: 0, cleared: 0, accountsWithOpen: 0, lastRun: null,
      rules: [{ruleId: 8, name: 'Monthly big mover', level: 'SECURITY', active: true, open: 0, approved: 0, cleared: 0, accountsWithOpen: 0}]}));
    spyOn(service, 'findTrend').and.returnValue(of([]));
    spyOn(service, 'findBreakAccounts').and.returnValue(of({content: [], totalElements: 0} as any));
    spyOn(service, 'recentRuns').and.returnValue(of([dqRun()]));
    const rules = TestBed.inject(DataQualityRuleService);
    spyOn(rules, 'findValues').and.returnValue(of(RULE_VALUES));
    spyOn(rules, 'findRules').and.returnValue(of({content: [rule], totalElements: 1} as any));
    findRule = spyOn(rules, 'findRule').and.returnValue(of(rule));
    spyOn(TestBed.inject(ProfileService), 'findProfiles').and.returnValue(of({content: [], totalElements: 0} as any));

    fixture = TestBed.createComponent(DqWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem(RAIL_COLLAPSED_KEY));

  it('opens on the Overview and creates Rules on its first visit, keeping both afterwards', () => {
    expect(shown('app-data-quality')).toBeTrue();
    expect(element('app-dq-rules')).toBeNull();
    const links = fixture.nativeElement.querySelectorAll('.rail-link.active');
    expect(links.length).toBe(1);
    expect(links[0].textContent).toContain('Overview');

    component.show('rules');
    fixture.detectChanges();
    expect(shown('app-dq-rules')).toBeTrue();
    expect(shown('app-data-quality')).toBeFalse();
    expect(element('app-data-quality')).not.toBeNull();

    // back on the Overview its rule names are read again
    findSummary.calls.reset();
    component.show('overview');
    fixture.detectChanges();
    expect(shown('app-data-quality')).toBeTrue();
    expect(findSummary).toHaveBeenCalled();
    expect(element('app-dq-rules')).not.toBeNull();
  });

  it('collapses the shared rail to icons and remembers it under its own key', () => {
    element('.rail-toggle').click();
    fixture.detectChanges();
    expect(element('.section-rail').classList).toContain('collapsed');
    expect(element('.rail-name')).toBeNull();
    expect(localStorage.getItem(RAIL_COLLAPSED_KEY)).toBe('true');

    const again = TestBed.createComponent(DqWorkspaceComponent);
    again.detectChanges();
    expect(again.nativeElement.querySelector('.section-rail').classList).toContain('collapsed');
    again.destroy();
  });

  it('switches sections from the rail\'s links', () => {
    const rulesLink = Array.from(fixture.nativeElement.querySelectorAll('.rail-link') as NodeListOf<HTMLElement>)
      .find(link => link.textContent!.includes('Rules'))!;
    rulesLink.click();
    fixture.detectChanges();
    expect(component.section).toBe('rules');
    expect(shown('app-dq-rules')).toBeTrue();
  });

  it('opens a rule from the Overview\'s edit link in Rules', async () => {
    overview().editRule.emit(8);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.section).toBe('rules');
    expect(findRule).toHaveBeenCalledWith(8);
    expect(element('app-dq-rule-detail')).not.toBeNull();
  });

  it('keeps a rule with unsaved changes open when a link asks for another', async () => {
    component.editRule(8);
    await fixture.whenStable();
    fixture.detectChanges();
    const detail = fixture.debugElement.query(e => e.componentInstance instanceof DqRuleDetailComponent).componentInstance;
    detail.form.markAsDirty();

    component.show('overview');
    component.editRule(9);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(findRule).not.toHaveBeenCalledWith(9);
    expect(component.rulesNote).toContain('Save or discard');
  });

  it('shows a rule\'s breaks on the Overview, at the rule\'s frequency', () => {
    component.show('rules');
    const show = spyOn(overview(), 'showRule').and.callThrough();

    component.showBreaks(rule);
    fixture.detectChanges();

    expect(component.section).toBe('overview');
    expect(show).toHaveBeenCalledWith(8, 'MONTHLY');
    expect(overview().query).toEqual(jasmine.objectContaining({frequency: 'MONTHLY', ruleId: 8}));
  });
});
