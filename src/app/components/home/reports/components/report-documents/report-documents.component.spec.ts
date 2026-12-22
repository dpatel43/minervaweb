/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ReportDocumentService} from '../../services/report-document.service';
import {ReportDocument} from '../../data/report-document';
import {ReportDocumentsComponent} from './report-documents.component';

describe('ReportDocumentsComponent', () => {
  let fixture: ComponentFixture<ReportDocumentsComponent>;
  let component: ReportDocumentsComponent;
  let service: jasmine.SpyObj<ReportDocumentService>;

  const document: ReportDocument = {
    documentId: 100001, reportId: 7, reportName: 'Growth monthly', reportType: 'HISTORY', format: 'PDF', accountId: 100010,
    accountName: 'Growth Equity', benchmarkId: 100009, benchmarkName: 'S&P 500', profileName: 'Country', startDate: '2026-01-01',
    endDate: '2026-11-30', period: 'M', fileName: 'Growth monthly - GROWTH - 2026-11-30.pdf', sizeBytes: 245_760, sha256: 'ab',
    rowCount: 1234, createdByName: 'rpt.admin', createdAt: '2026-12-22T10:00:00', mine: false
  };

  beforeEach(async () => {
    service = jasmine.createSpyObj<ReportDocumentService>('ReportDocumentService', ['find', 'download']);
    service.find.and.returnValue(of({content: [document], totalElements: 1} as any));
    service.download.and.returnValue(of(new Blob()));
    await TestBed.configureTestingModule({
      declarations: [ReportDocumentsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, {provide: ReportDocumentService, useValue: service}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportDocumentsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the documents with what they were made for', () => {
    expect(service.find).toHaveBeenCalledWith({mine: false, format: '', text: ''}, 0, 50);
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('1 document');
    expect(text).toContain('Growth monthly - GROWTH - 2026-11-30.pdf');
    expect(text).toContain('2026-01-01 to 2026-11-30');
    expect(text).toContain('Monthly');
    expect(text).toContain('240 KB');
    expect(text).toContain('1,234');
    expect(text).toContain('rpt.admin');
  });

  it('filters by Made by me and format at once, and downloads a document', () => {
    component.mine = true;
    component.format = 'XLSX';
    component.onFilterChange();
    expect(service.find).toHaveBeenCalledWith({mine: true, format: 'XLSX', text: ''}, 0, 50);
    component.download(document);
    expect(service.download).toHaveBeenCalledWith(document);
    expect(component.downloading).toBeNull();
    expect(component.datesText({...document, startDate: undefined})).toBe('As of 2026-11-30');
  });
});
