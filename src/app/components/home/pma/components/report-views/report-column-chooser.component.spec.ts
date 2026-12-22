/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {ReportViewService} from '../../services/report-view.service';
import {ReportColumn} from '../../data/report-views/report-view';
import {ReportColumnChooserComponent} from './report-column-chooser.component';

describe('ReportColumnChooserComponent', () => {
  let component: ReportColumnChooserComponent;
  let fixture: ComponentFixture<ReportColumnChooserComponent>;
  let views: jasmine.SpyObj<ReportViewService>;
  let emitted: ReportColumn[][];

  const columns: ReportColumn[] = [{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'CompositeEndMV', side: 'ACCOUNT'}];

  beforeEach(async () => {
    views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['fields', 'forgetFields']);
    views.fields.and.returnValue(of([
      {name: 'CompositeEndMV', type: 'COMPOSITE', percent: false},
      {name: 'BaseTotalRor', type: 'CALCULATED', percent: true},
      {name: 'CompositeBaseAdjustedMarketValue', type: 'COMPOSITE', percent: false}
    ]));
    await TestBed.configureTestingModule({
      declarations: [ReportColumnChooserComponent],
      imports: [MineraCommonModule],
      providers: [{provide: ReportViewService, useValue: views}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportColumnChooserComponent);
    component = fixture.componentInstance;
    component.reportType = 'HISTORY';
    component.columns = columns;
    component.defaultColumns = [{field: 'BaseTotalRor', side: 'BENCHMARK'}];
    emitted = [];
    component.columnsChange.subscribe(c => emitted.push(c));
    fixture.detectChanges();
  });

  it('reads the profile\'s fields once, sorted by label, and searches them', () => {
    component.profileId = 3;
    component.load();
    component.load();
    expect(views.fields).toHaveBeenCalledOnceWith('HISTORY', 3);
    expect(component.fields.map(f => f.name)).toEqual(['CompositeBaseAdjustedMarketValue', 'CompositeEndMV', 'BaseTotalRor']);
    component.search = 'emv';
    expect(component.shownFields.map(f => f.name)).toEqual(['CompositeEndMV']);

    component.profileId = 4;
    component.load();
    expect(views.fields).toHaveBeenCalledWith('HISTORY', 4);
  });

  it('forgets fields it couldn\'t read, so the next opening tries again', () => {
    views.fields.and.returnValue(throwError(() => new HttpErrorResponse({status: 500})));
    component.load();
    expect(component.error).toBeTruthy();
    expect(views.forgetFields).toHaveBeenCalledWith('HISTORY', null);
  });

  it('adds a field on one side at the end and removes it again', () => {
    component.toggle('CompositeEndMV', 'BENCHMARK');
    expect(emitted[0]).toEqual([...columns, {field: 'CompositeEndMV', side: 'BENCHMARK'}]);
    component.toggle('BaseTotalRor', 'ACCOUNT');
    expect(emitted[1]).toEqual([{field: 'CompositeEndMV', side: 'ACCOUNT'}]);
  });

  it('moves, removes and resets columns', () => {
    component.move(0, 1);
    expect(emitted[0].map(c => c.field)).toEqual(['CompositeEndMV', 'BaseTotalRor']);
    component.move(0, -1);
    expect(emitted.length).withContext('nothing above the first').toBe(1);
    component.remove(1);
    expect(emitted[1]).toEqual([columns[0]]);
    component.reset();
    expect(emitted[2]).toEqual([{field: 'BaseTotalRor', side: 'BENCHMARK'}]);
  });

  it('keeps periods in their usual order and at least one', () => {
    const periods: string[][] = [];
    component.periodsChange.subscribe(p => periods.push(p));
    component.periodOptions = [{key: 'MTD', label: 'Month to Date'}, {key: 'QTD', label: 'Quarter to Date'}, {key: 'YTD', label: 'Year to Date'}];
    component.periods = ['YTD'];
    component.togglePeriod('MTD');
    expect(periods[0]).toEqual(['MTD', 'YTD']);
    component.togglePeriod('YTD');
    expect(periods.length).toBe(1);
  });
});
