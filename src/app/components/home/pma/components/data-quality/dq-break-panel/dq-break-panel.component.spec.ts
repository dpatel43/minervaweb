/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SimpleChange} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {BreakComment, DataQualityBreak} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DataQualityService} from '../../../services/data-quality.service';
import {dqBreak} from '../dq-breaks/dq-breaks.component.spec';
import {DqBreakPanelComponent} from './dq-break-panel.component';

describe('DqBreakPanelComponent', () => {
  let component: DqBreakPanelComponent;
  let fixture: ComponentFixture<DqBreakPanelComponent>;
  let findComments: jasmine.Spy;
  let service: DataQualityService;

  const thread: BreakComment[] = [
    {commentId: 1, breakId: 100338, action: 'SYSTEM', text: 'Value changed from (5.0000%) to (5.8428%) after approval', createdBy: null,
      createdAt: '2026-12-12T14:00:00Z'},
    {commentId: 2, breakId: 100338, action: 'APPROVE', text: 'Corporate action', createdBy: 'suadmin', createdAt: '2026-12-12T14:01:00Z'}
  ];

  const show = (item: DataQualityBreak, previous?: DataQualityBreak) => {
    component.item = item;
    component.ngOnChanges({item: new SimpleChange(previous, item, !previous)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqBreakPanelComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(DataQualityService);
    findComments = spyOn(service, 'findComments').and.returnValue(of(thread));
    fixture = TestBed.createComponent(DqBreakPanelComponent);
    component = fixture.componentInstance;
    component.values = RULE_VALUES;
  });

  it('lists the values the condition reads first, at the run and now, and flags a change', () => {
    show(dqBreak({storedValues: {baseReturn: -0.06, weight: 0.010336, beginMv: 29463415.13}}));

    const lines = component.valueLines;
    expect(lines.map(l => l.name)).toEqual(['baseReturn', 'weight', 'beginMv']);
    expect(lines[0]).toEqual(jasmine.objectContaining({atRun: '(5.8428%)', now: '(6.0000%)', used: true, breakValue: true, changed: true}));
    expect(lines[1]).toEqual(jasmine.objectContaining({atRun: '', now: '1.0336%', used: false, changed: false}));
    expect(component.notStored).toBeFalse();
  });

  it('shows the history, the system\'s notes as such', () => {
    show(dqBreak());

    expect(findComments).toHaveBeenCalledWith(100338);
    const items = fixture.nativeElement.querySelectorAll('.thread-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Data quality check');
    expect(items[0].textContent).toContain('system');
    expect(items[1].textContent).toContain('Approved');
  });

  it('loads the history again when the same break was approved or reopened, not on every change', () => {
    const open = dqBreak();
    show(open);
    show({...open, commentCount: 1}, open);
    expect(findComments).toHaveBeenCalledTimes(1);

    show({...open, status: 'APPROVED', updatedAt: '2026-12-12T15:00:00Z'}, open);
    expect(findComments).toHaveBeenCalledTimes(2);
  });

  it('adds a comment and tells the list', () => {
    show(dqBreak());
    const added: BreakComment = {commentId: 3, breakId: 100338, action: 'COMMENT', text: 'Ticket 4411', createdBy: 'suadmin', createdAt: ''};
    const add = spyOn(service, 'addComment').and.returnValue(of(added));
    const commented = jasmine.createSpy('commented');
    component.commented.subscribe(commented);

    component.comment.setValue('  ');
    component.addComment();
    expect(add).not.toHaveBeenCalled();

    component.comment.setValue(' Ticket 4411 ');
    component.addComment();

    expect(add).toHaveBeenCalledWith(100338, 'Ticket 4411');
    expect(component.comments.length).toBe(3);
    expect(component.comment.value).toBe('');
    expect(commented).toHaveBeenCalledWith(added);
  });

  it('opens the break\'s rule from its name', () => {
    show(dqBreak());
    const edit = jasmine.createSpy('editRule');
    component.editRule.subscribe(edit);
    (fixture.nativeElement.querySelector('.rule-link') as HTMLElement).click();
    expect(edit).toHaveBeenCalledWith(7);
  });
});
