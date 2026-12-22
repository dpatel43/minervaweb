/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ReportType} from '../../pma/data/report-views/report-view';

export type DocumentFormat = 'PDF' | 'XLSX';

export const FORMAT_LABELS: Record<DocumentFormat, string> = {PDF: 'PDF', XLSX: 'Excel'};

/** A document to make from a saved report: the format, and what the report leaves to run time */
export interface ReportDocumentRequest {
  format: DocumentFormat;
  accountId?: number;
  benchmarkId?: number;
  startDate?: string;
  endDate?: string;
}

/** A document made on the server from a saved report (backend ReportDocumentVO) */
export interface ReportDocument {
  documentId: number;
  reportId?: number;
  /** Set on a pack made from a template; its reportType is then TEMPLATE */
  templateId?: number;
  reportName: string;
  reportType: ReportType | 'TEMPLATE';
  format: DocumentFormat;
  accountId: number;
  accountCode?: string;
  accountName?: string;
  benchmarkId?: number;
  benchmarkCode?: string;
  benchmarkName?: string;
  profileName?: string;
  startDate?: string;
  endDate: string;
  period?: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  rowCount: number;
  createdBy?: number;
  createdByName?: string;
  createdAt: string;
  mine: boolean;
}

/** The branding of report documents (backend ReportBrandingVO); logo is sent only to replace ('data:…') or remove ('') it */
export interface ReportBranding {
  firmName: string;
  primaryColor: string;
  pageSize: 'LETTER' | 'A4';
  footerText?: string;
  disclaimer?: string;
  hasLogo?: boolean;
  logoType?: string;
  logo?: string;
  updatedAt?: string;
  updatedByName?: string;
  version: number;
}

/** "1.2 MB", "840 KB" */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
