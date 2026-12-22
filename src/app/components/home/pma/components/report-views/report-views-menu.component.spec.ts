/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {provideRouter} from '@angular/router';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ReportViewService} from '../../services/report-view.service';
import {ReportDefinition, ReportViewState} from '../../data/report-views/report-view';
import {OpenView, ReportViewsMenuComponent} from './report-views-menu.component';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {TabService} from '../../../../../services/tabs/tab.service';
import {fakeAsync, flushMicrotasks} from '@angular/core/testing';

describe('ReportViewsMenuComponent', () => {
  let component: ReportViewsMenuComponent;
  let fixture: ComponentFixture<ReportViewsMenuComponent>;
  let views: jasmine.SpyObj<ReportViewService>;
  let opened: OpenView[];

  const state: ReportViewState = {
    criteria: {accountId: 100010, profileId: 3, endDate: {rule: 'FIXED', date: '2026-11-30'}, startDate: {rule: 'FIXED', date: '2026-01-01'}},
    layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}]}
  };
  const view = (id: number, name: string, mine: boolean, extra: Partial<ReportDefinition> = {}): ReportDefinition =>
    ({reportId: id, version: 0, name, reportType: 'HISTORY', visibility: mine ? 'PRIVATE' : 'ALL', mine, ownerName: 'Rpt Beta',
      criteria: {}, layout: {columns: []}, ...extra});

  beforeEach(async () => {
    views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['findViews', 'findView', 'save', 'delete', 'copy']);
    await TestBed.configureTestingModule({
      declarations: [ReportViewsMenuComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportViewService, useValue: views}]
    }).compileComponents();
    localStorage.removeItem('minerva.test.view');
    localStorage.removeItem('minerva.test.viewLayoutOnly');
  });

  const create = () => {
    fixture = TestBed.createComponent(ReportViewsMenuComponent);
    component = fixture.componentInstance;
    component.reportType = 'HISTORY';
    component.storageKey = 'minerva.test';
    component.capture = () => state;
    opened = [];
    component.open.subscribe(o => opened.push(o));
    fixture.detectChanges();
  };

  it('splits the list into my views and those shared with me', () => {
    create();
    views.findViews.and.returnValue(of({content: [view(1, 'Mine', true), view(2, 'Theirs', false)]} as any));
    component.loadList();
    expect(component.mine.map(v => v.name)).toEqual(['Mine']);
    expect(component.shared.map(v => v.name)).toEqual(['Theirs']);
  });

  it('opens a view, remembers it, and names it again on the next visit without opening it', () => {
    create();
    views.findView.and.returnValue(of(view(7, 'Quarterly', true)));
    component.openView(view(7, 'Quarterly', true));
    expect(opened).toEqual([{view: jasmine.objectContaining({reportId: 7}), layoutOnly: false}]);
    expect(localStorage.getItem('minerva.test.view')).toBe('7');

    create();
    expect(component.currentName).toBe('Quarterly');
    expect(opened).withContext('the screen kept its own layout').toEqual([]);
  });

  it('forgets a remembered view that is gone', () => {
    localStorage.setItem('minerva.test.view', '9');
    views.findView.and.returnValue(throwError(() => new HttpErrorResponse({status: 400})));
    create();
    expect(component.current).toBeNull();
    expect(localStorage.getItem('minerva.test.view')).toBe('');
  });

  it('opens views as layout only when the box is ticked, and remembers the choice', () => {
    create();
    component.toggleLayoutOnly();
    component.openDefault();
    expect(opened).toEqual([{view: null, layoutOnly: true}]);
    create();
    expect(component.layoutOnly).toBeTrue();
  });

  it('saves a new view with the screen\'s state and the date rules chosen', () => {
    create();
    views.save.and.callFake(v => of({...v, reportId: 11, version: 0, mine: true}));
    component.saveAs();
    const d = component.dialog!;
    d.name = '  Rolling year  ';
    d.endRule = 'LAST_MONTH_END';
    d.startRule = 'YEARS_BACK';
    d.startCount = 1;
    component.submitDialog();
    const sent = views.save.calls.mostRecent().args[0];
    expect(sent.name).toBe('Rolling year');
    expect(sent.reportId).toBeUndefined();
    expect(sent.criteria.endDate).toEqual({rule: 'LAST_MONTH_END'});
    expect(sent.criteria.startDate).toEqual({rule: 'YEARS_BACK', count: 1});
    expect(sent.layout).toBe(state.layout);
    expect(component.dialog).toBeNull();
    expect(component.currentName).toBe('Rolling year');
  });

  it('saves the layout only when criteria are left out, and checks the name and group', () => {
    create();
    views.save.and.callFake(v => of({...v, reportId: 12, version: 0, mine: true}));
    component.saveAs();
    const d = component.dialog!;
    component.submitDialog();
    expect(d.error).toBe('Give the view a name.');
    d.name = 'Shared';
    d.visibility = 'GROUP';
    component.submitDialog();
    expect(d.error).toContain('ACL group');
    d.visibility = 'PRIVATE';
    d.withCriteria = false;
    component.submitDialog();
    expect(views.save.calls.mostRecent().args[0].criteria).toEqual({});
  });

  it('updates the open view with its version, and shows the server\'s refusal in the dialog', () => {
    create();
    component.current = view(5, 'Mine', true, {version: 3, criteria: {endDate: {rule: 'LAST_BUSINESS_DAY'}}});
    views.save.and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {message: 'Changed by someone else.'}})));
    component.saveChanges();
    expect(component.dialog!.endRule).toBe('LAST_BUSINESS_DAY');
    component.submitDialog();
    const sent = views.save.calls.mostRecent().args[0];
    expect([sent.reportId, sent.version]).toEqual([5, 3]);
    expect(component.dialog!.error).toBe('Changed by someone else.');
  });

  it('copies a view shared with me, never one of mine; Save changes and Delete only for mine', () => {
    create();
    component.current = view(2, 'Theirs', false);
    component.saveChanges();
    component.confirmDelete();
    expect(component.dialog).toBeNull();
    views.copy.and.returnValue(of(view(20, 'Copy of Theirs', true)));
    component.copyCurrent();
    expect(component.currentName).toBe('Copy of Theirs');
    component.copyCurrent();
    expect(views.copy).toHaveBeenCalledTimes(1);
  });

  it('deletes the open view and goes back to Default', () => {
    create();
    component.current = view(5, 'Mine', true);
    views.delete.and.returnValue(of(null));
    component.confirmDelete();
    component.submitDialog();
    expect(views.delete).toHaveBeenCalled();
    expect(opened).toEqual([{view: null, layoutOnly: false}]);
    expect(component.current).toBeNull();
  });

  it('leaves the start date out on Performance Summary', () => {
    create();
    component.reportType = 'SUMMARY';
    views.save.and.callFake(v => of({...v, reportId: 13, version: 0, mine: true}));
    component.saveAs();
    component.dialog!.name = 'Summary';
    component.submitDialog();
    const sent = views.save.calls.mostRecent().args[0];
    expect(sent.criteria.startDate).toBeUndefined();
    expect(sent.criteria.endDate).toEqual({rule: 'FIXED', date: '2026-11-30'});
  });

  it('takes a report run from the Reports screen meant for its tab, with its criteria', fakeAsync(() => {
    spyOn(TestBed.inject(TabService), 'open');
    const links = TestBed.inject(ReportLinkService);
    // The test's route is the root: its tab URL is '/'
    (links as any).pending.next({tabUrl: '/elsewhere', view: view(3, 'Not mine to take', true)});
    create();
    flushMicrotasks();
    expect(opened).toEqual([]);

    (links as any).pending.next({tabUrl: '/', view: view(4, 'Run me', true, {criteria: {accountId: 5}})});
    component.layoutOnly = true;
    flushMicrotasks();
    expect(opened).toEqual([{view: jasmine.objectContaining({reportId: 4}), layoutOnly: false}]);
    expect(component.currentName).toBe('Run me');
    expect(localStorage.getItem('minerva.test.view')).toBe('4');
    expect(links.take('/')).withContext('taken once').toBeNull();
  }));

  it('lets a user who may edit shared views save changes to and delete one', () => {
    create();
    component.current = view(5, 'Theirs', false, {editable: true});
    expect(component.canEdit).toBeTrue();
    component.current = view(6, 'Theirs too', false);
    expect(component.canEdit).toBeFalse();
    component.saveChanges();
    expect(component.dialog).toBeNull();
  });
});
