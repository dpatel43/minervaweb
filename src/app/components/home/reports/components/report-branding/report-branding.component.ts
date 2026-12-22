/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ReportBranding} from '../../data/report-document';
import {ReportDocumentService} from '../../services/report-document.service';

/** The server's limits (ReportBrandingService) */
export const MAX_LOGO_BYTES = 512 * 1024;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_LUMINANCE = 0.45;

/** WCAG relative luminance of #rrggbb, as the server works it out */
export function luminance(color: string): number {
  const rgb = parseInt(color.slice(1), 16);
  const linear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(rgb >> 16 & 0xff) + 0.7152 * linear(rgb >> 8 & 0xff) + 0.0722 * linear(rgb & 0xff);
}

/**
 * Reports > Branding: the firm's name, logo, colour, page size, footer and disclaimer on every report document, with a
 * sketch of a PDF's top. One branding for the tenant; the server checks everything again and refuses a stale save.
 */
@Component({
  selector: 'app-report-branding',
  templateUrl: './report-branding.component.html',
  styleUrls: ['./report-branding.component.css'],
  standalone: false
})
export class ReportBrandingComponent implements OnInit, OnDestroy {

  branding: ReportBranding | null = null;
  loading = false;
  saving = false;
  dirty = false;
  saved = false;
  error = '';
  loadError = '';
  /** What the logo picker shows: the stored logo, a picked file, or nothing */
  logoUrl: string | null = null;
  /** A picked file as a data URL, '' to remove the stored logo, undefined to keep it */
  private logoChange: string | undefined;
  private objectUrl: string | null = null;

  constructor(private service: ReportDocumentService) {
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.releaseObjectUrl();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.service.branding().pipe(finalize(() => this.loading = false)).subscribe({
      next: branding => {
        this.branding = branding;
        this.dirty = false;
        this.logoChange = undefined;
        this.loadLogo(branding);
      },
      error: e => this.loadError = apiErrorMessage(e)
    });
  }

  private loadLogo(branding: ReportBranding): void {
    this.releaseObjectUrl();
    this.logoUrl = null;
    if (!branding.hasLogo) {
      return;
    }
    this.service.logo().subscribe({
      next: blob => {
        this.objectUrl = URL.createObjectURL(blob);
        this.logoUrl = this.objectUrl;
      },
      error: () => this.logoUrl = null
    });
  }

  private releaseObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  changed(): void {
    this.dirty = true;
    this.saved = false;
  }

  /** The colour as typed, or the editor's default while it isn't #rrggbb (the colour input needs one) */
  get pickerColor(): string {
    return COLOR.test(this.branding?.primaryColor ?? '') ? this.branding!.primaryColor : '#1f3a5f';
  }

  get colorProblem(): string {
    const color = this.branding?.primaryColor?.trim() ?? '';
    if (!COLOR.test(color)) {
      return 'Enter the colour as #rrggbb.';
    }
    return luminance(color) > MAX_LUMINANCE ? 'Too light: the tables’ group headers have white text on it.' : '';
  }

  get problem(): string {
    if (!this.branding?.firmName?.trim()) {
      return 'Enter the firm’s name.';
    }
    return this.colorProblem;
  }

  onLogoPicked(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.error = '';
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      this.error = 'The logo must be a PNG or JPEG file.';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.error = `The logo is ${Math.round(file.size / 1024)} KB; it can be at most 512 KB.`;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.logoChange = reader.result as string;
      this.releaseObjectUrl();
      this.logoUrl = this.logoChange;
      this.changed();
    };
    reader.onerror = () => this.error = 'The logo couldn’t be read.';
    reader.readAsDataURL(file);
  }

  removeLogo(): void {
    this.logoChange = '';
    this.releaseObjectUrl();
    this.logoUrl = null;
    this.changed();
  }

  save(): void {
    if (!this.branding || this.saving) {
      return;
    }
    this.error = this.problem;
    if (this.error) {
      return;
    }
    this.saving = true;
    const body: ReportBranding = {...this.branding, logo: this.logoChange};
    delete body.hasLogo;
    this.service.saveBranding(body).pipe(finalize(() => this.saving = false)).subscribe({
      next: branding => {
        this.branding = branding;
        this.dirty = false;
        this.saved = true;
        if (this.logoChange !== undefined) {
          this.logoChange = undefined;
          this.loadLogo(branding);
        }
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }
}
