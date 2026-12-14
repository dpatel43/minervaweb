/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SimpleChange} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {Page} from '../../../../../models/page';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {GipsNote, NoteSuggestion} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsNotesComponent} from './gips-notes.component';

describe('GipsNotesComponent', () => {
  let component: GipsNotesComponent;
  let fixture: ComponentFixture<GipsNotesComponent>;
  let find: jasmine.Spy;
  let findSuggestions: jasmine.Spy;
  let add: jasmine.Spy;
  let end: jasmine.Spy;
  let dismiss: jasmine.Spy;

  const note = (overrides: Partial<GipsNote> = {}): GipsNote => ({
    noteId: 1, compositeId: 400101, topic: 'OTHER', topicLabel: 'Other', text: 'Text', startDate: '2026-01-01', endDate: null,
    createdBy: 'suadmin', createdAt: '2026-01-01T10:00:00Z', endedBy: null, endedAt: null, ...overrides
  });
  const renamed: NoteSuggestion = {
    eventId: 100007, topic: 'NAME_CHANGE', topicLabel: 'Name change', text: 'On December 14, 2026, the name changed.', reason: null,
    changedBy: 'suadmin', changedAt: '2026-12-14T13:03:05Z'
  };
  const create = (compositeId: number | null) => {
    fixture = TestBed.createComponent(GipsNotesComponent);
    component = fixture.componentInstance;
    component.compositeId = compositeId;
    component.ngOnChanges({compositeId: new SimpleChange(undefined, compositeId, true)});
    fixture.detectChanges();
  };
  const click = (text: string) => {
    (Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLElement[]).find(b => b.textContent!.trim() === text)!.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsNotesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    find = spyOn(service, 'findNotes').and.returnValue(of({content: [note()], totalElements: 1} as unknown as Page<GipsNote>));
    findSuggestions = spyOn(service, 'findNoteSuggestions').and.returnValue(of([renamed]));
    add = spyOn(service, 'addNote').and.returnValue(of(note()));
    end = spyOn(service, 'endNote').and.returnValue(of(note()));
    dismiss = spyOn(service, 'dismissNoteSuggestion').and.returnValue(of(undefined));
  });

  it('shows the firm\'s notes without suggestions', () => {
    create(null);
    expect(find).toHaveBeenCalledOnceWith(null, 0, 25);
    expect(findSuggestions).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#gipsSuggestions')).toBeNull();
    expect(fixture.nativeElement.querySelector('#firmNoteTable')).not.toBeNull();
  });

  it('adds nothing until the user does, also from a suggestion', () => {
    create(400101);
    click('Write a note');
    expect(add).not.toHaveBeenCalled();
    expect(component.form.value.text).toBe(renamed.text);

    component.form.patchValue({text: ' It was renamed. ', start: new Date(2026, 11, 14), end: new Date(2027, 11, 31)});
    component.add();
    expect(add).toHaveBeenCalledOnceWith({
      compositeId: 400101, topic: 'NAME_CHANGE', text: 'It was renamed.', startDate: '2026-12-14', endDate: '2027-12-31', eventId: 100007
    });
    expect(component.eventId).toBeNull();
    expect(findSuggestions).toHaveBeenCalledTimes(2);
  });

  it('needs a topic and a text', () => {
    create(400101);
    component.add();
    expect(add).not.toHaveBeenCalled();
    expect(component.check.error('topic')).toBe('Required');
    expect(component.check.error('text')).toBe('Required');
  });

  it('dismisses a suggestion', () => {
    create(400101);
    findSuggestions.and.returnValue(of([]));
    click('Not needed');
    expect(dismiss).toHaveBeenCalledOnceWith(400101, 100007);
    expect(fixture.nativeElement.querySelector('#gipsSuggestions')).toBeNull();
  });

  it('ends a note after asking, and offers nothing for one that is over', () => {
    create(400101);
    click('End');
    expect(end).not.toHaveBeenCalled();
    click('End the note');
    expect(end).toHaveBeenCalledOnceWith(1);
    expect(component.isOver(note({endedAt: '2026-12-14T13:03:05Z'}))).toBeTrue();
    expect(component.isOver(note({endDate: '2020-01-01'}))).toBeTrue();
    expect(component.isOver(note())).toBeFalse();
  });

  it('keeps the text when the API refuses it', () => {
    create(400101);
    add.and.returnValue(throwError(() => new Error('refused')));
    component.form.patchValue({topic: 'OTHER', text: 'Mine'});
    component.add();
    expect(component.form.value.text).toBe('Mine');
    expect(component.busy).toBeFalse();
  });
});
