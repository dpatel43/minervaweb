/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ClassificationCode} from '../../data/classification';
import {ClassificationService} from '../../services/classification.service';
import {ClassificationCodePickerComponent} from './code-picker.component';

const food: ClassificationCode = {
  codeId: 111, levelId: 502, levelNo: 2, levelName: 'Major Group', code: '20', name: 'Food And Kindred Products', parentId: 101,
  sortOrder: 0, active: true, childCount: 0, ancestors: [{codeId: 101, code: 'D', name: 'Manufacturing'}]
};

describe('ClassificationCodePickerComponent', () => {
  let fixture: ComponentFixture<ClassificationCodePickerComponent>;
  let component: ClassificationCodePickerComponent;
  let search: jasmine.Spy;
  let changes: unknown[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ClassificationCodePickerComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    search = spyOn(TestBed.inject(ClassificationService), 'search').and.returnValue(of([food]));
    fixture = TestBed.createComponent(ClassificationCodePickerComponent);
    component = fixture.componentInstance;
    component.schemeId = 10;
    component.schemeName = 'SIC';
    changes = [];
    component.registerOnChange(v => changes.push(v));
    fixture.detectChanges();
  });

  it('searches the active codes of its scheme and sends the pick', fakeAsync(() => {
    component.onText('food');
    tick(300);
    expect(search).toHaveBeenCalledOnceWith(10, 'food', true, 20);
    expect(component.results).toEqual([food]);

    component.pick(food);
    fixture.detectChanges();

    expect(changes).toEqual([jasmine.objectContaining({codeId: 111, code: '20'})]);
    expect(component.results).toEqual([]);
    expect(component.path).toBe('D Manufacturing');
    expect(fixture.nativeElement.textContent).toContain('Food And Kindred Products');
  }));

  it('clears to none and flags a retired code', () => {
    component.writeValue({codeId: 102, code: 'X', name: 'Retired Division', levelName: 'Division', active: false, ancestors: []});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Retired');

    component.clear();
    fixture.detectChanges();

    expect(changes).toEqual([null]);
    expect(fixture.nativeElement.textContent).toContain('Not classified');
  });

  it('shows no search when disabled', () => {
    component.setDisabledState(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });
});
