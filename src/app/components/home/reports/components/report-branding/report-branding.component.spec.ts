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
import {ReportBranding} from '../../data/report-document';
import {luminance, ReportBrandingComponent} from './report-branding.component';

describe('ReportBrandingComponent', () => {
  let fixture: ComponentFixture<ReportBrandingComponent>;
  let component: ReportBrandingComponent;
  let service: jasmine.SpyObj<ReportDocumentService>;

  const branding = (): ReportBranding => ({firmName: 'Minerva', primaryColor: '#1f3a5f', pageSize: 'LETTER', footerText: 'For professionals',
    disclaimer: 'Past performance…', hasLogo: false, version: 0});

  beforeEach(async () => {
    service = jasmine.createSpyObj<ReportDocumentService>('ReportDocumentService', ['branding', 'saveBranding', 'logo']);
    service.branding.and.returnValue(of(branding()));
    service.saveBranding.and.callFake(b => of({...b, version: b.version + 1, logo: undefined}));
    await TestBed.configureTestingModule({
      declarations: [ReportBrandingComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, {provide: ReportDocumentService, useValue: service}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportBrandingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the branding and a sketch of a PDF in its colour', () => {
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Growth monthly by country');
    expect(text).toContain('For professionals');
    expect(component.dirty).toBeFalse();
    expect(service.logo).not.toHaveBeenCalled();
  });

  it('checks the colour as the server does before saving', () => {
    component.branding!.primaryColor = '#f0e68c';
    component.changed();
    component.save();
    expect(component.error).toBe('Too light: the tables’ group headers have white text on it.');
    component.branding!.primaryColor = 'navy';
    expect(component.colorProblem).toBe('Enter the colour as #rrggbb.');
    expect(service.saveBranding).not.toHaveBeenCalled();
    expect(luminance('#ffffff')).toBeCloseTo(1, 5);
    expect(luminance('#1f3a5f')).toBeLessThan(0.45);
  });

  it('saves without a logo change unless one was picked or removed', () => {
    component.branding!.firmName = 'Acme';
    component.changed();
    component.save();
    expect(service.saveBranding).toHaveBeenCalledWith(jasmine.objectContaining({firmName: 'Acme', logo: undefined, version: 0}));
    expect(component.saved).toBeTrue();
    expect(component.branding!.version).toBe(1);

    component.removeLogo();
    component.save();
    expect(service.saveBranding.calls.mostRecent().args[0].logo).toBe('');
  });
});
