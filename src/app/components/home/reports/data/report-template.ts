/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {DateRule, ReportType, Visibility} from '../../pma/data/report-views/report-view';

/** Document templates (custom reports phase 3b): a pack of sections made into one PDF for an account and dates */
export type SectionKind = 'COVER' | 'FIGURES' | 'CHART' | 'TABLE' | 'TEXT';
export type ChartKind = 'GROWTH' | 'PERIOD_RETURNS' | 'EFFECTS';
export type TileSide = 'ACCOUNT' | 'BENCHMARK' | 'DIFFERENCE';
export type ChartHeight = 'HALF' | 'FULL';

/** One key figure: a column of the section's report, the portfolio's, the benchmark's or the difference */
export interface FigureTile {
  label?: string;
  field: string;
  side: TileSide;
  /** Summary only: which of its periods */
  period?: string;
}

/** A section; which settings it has depends on its kind (backend ReportTemplateSectionVO) */
export interface TemplateSection {
  kind: SectionKind;
  reportId?: number;
  heading?: string;
  subtitle?: string;
  preparedFor?: string;
  text?: string;
  newPage?: boolean;
  tiles?: FigureTile[];
  chartKind?: ChartKind;
  field?: string;
  height?: ChartHeight;
  // Read only, from the API
  reportName?: string;
  reportType?: ReportType;
}

/** What a pack is made for unless the user chooses otherwise when making it */
export interface TemplateCriteria {
  accountId?: number;
  benchmarkId?: number;
  startDate?: DateRule;
  endDate?: DateRule;
  // Read only, from the API
  accountName?: string;
  accountCode?: string;
  benchmarkName?: string;
  benchmarkCode?: string;
  resolvedStartDate?: string;
  resolvedEndDate?: string;
}

/** A document template (backend ReportTemplateVO) */
export interface ReportTemplate {
  templateId?: number;
  name: string;
  description?: string;
  visibility: Visibility;
  aclGroupId?: number | null;
  criteria: TemplateCriteria;
  sections: TemplateSection[];
  version?: number;
  // Read only, from the API
  aclGroupName?: string;
  ownerName?: string;
  mine?: boolean;
  editable?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

/** Which templates a list shows */
export type TemplateScope = 'any' | 'mine' | 'shared' | 'allShared';

export const SECTION_KINDS: { kind: SectionKind; label: string; icon: string; help: string }[] = [
  {kind: 'COVER', label: 'Cover', icon: 'bi-journal-richtext', help: 'A title page, with contents when three or more sections follow'},
  {kind: 'FIGURES', label: 'Key figures', icon: 'bi-grid-3x2-gap', help: 'Up to six numbers from a saved report, as tiles'},
  {kind: 'CHART', label: 'Chart', icon: 'bi-graph-up', help: 'Growth of 100, period returns or attribution effects'},
  {kind: 'TABLE', label: 'Table', icon: 'bi-table', help: "A saved report's table, as its PDF shows it"},
  {kind: 'TEXT', label: 'Text', icon: 'bi-text-paragraph', help: 'Your own words, with placeholders'}
];

export const SECTION_LABELS: Record<SectionKind, string> = {
  COVER: 'Cover', FIGURES: 'Key figures', CHART: 'Chart', TABLE: 'Table', TEXT: 'Text'
};

export const CHART_KINDS: { kind: ChartKind; label: string; reportType: ReportType; help: string }[] = [
  {kind: 'GROWTH', label: 'Growth of 100', reportType: 'HISTORY', help: 'The cumulative return, portfolio and benchmark, a line each'},
  {kind: 'PERIOD_RETURNS', label: 'Period returns', reportType: 'HISTORY', help: "A pair of bars for each of the report's periods"},
  {kind: 'EFFECTS', label: 'Attribution effects', reportType: 'ATTRIBUTION', help: 'Allocation, selection and interaction by category'}
];

export const CHART_LABELS: Record<ChartKind, string> = {
  GROWTH: 'Growth of 100', PERIOD_RETURNS: 'Period returns', EFFECTS: 'Attribution effects'
};

export const TILE_SIDES: { side: TileSide; label: string }[] = [
  {side: 'ACCOUNT', label: 'Portfolio'},
  {side: 'BENCHMARK', label: 'Benchmark'},
  {side: 'DIFFERENCE', label: 'Portfolio − benchmark'}
];

/** The placeholders text can use; the server fills them in when it makes the PDF */
export const PLACEHOLDERS: { name: string; label: string }[] = [
  {name: 'account.name', label: 'Account name'},
  {name: 'account.code', label: 'Account code'},
  {name: 'benchmark.name', label: 'Benchmark name'},
  {name: 'benchmark.code', label: 'Benchmark code'},
  {name: 'startDate', label: 'Start date'},
  {name: 'endDate', label: 'End date'},
  {name: 'firm.name', label: 'Firm name'}
];

export const MAX_SECTIONS = 20;
export const MAX_TILES = 6;

/** The report types a section of the kind may show (none: it reads no report) */
export function reportTypesFor(section: Pick<TemplateSection, 'kind' | 'chartKind'>): ReportType[] {
  switch (section.kind) {
    case 'TABLE':
    case 'FIGURES':
      return ['SUMMARY', 'HISTORY', 'ATTRIBUTION'];
    case 'CHART':
      return section.chartKind ? [CHART_KINDS.find(c => c.kind === section.chartKind)!.reportType] : ['HISTORY', 'ATTRIBUTION'];
    default:
      return [];
  }
}

/** A new section of the kind, with its kind's defaults */
export function newSection(kind: SectionKind): TemplateSection {
  switch (kind) {
    case 'COVER':
      return {kind, heading: 'Performance review'};
    case 'FIGURES':
      return {kind, heading: 'Key figures', tiles: []};
    case 'CHART':
      return {kind, chartKind: 'GROWTH', height: 'HALF'};
    case 'TEXT':
      return {kind, heading: '', text: ''};
    default:
      return {kind, newPage: false};
  }
}

/** A section's line in the sections list: its heading, else what it shows */
export function sectionSummary(section: TemplateSection): string {
  if (section.heading?.trim()) {
    return section.heading.trim();
  }
  switch (section.kind) {
    case 'CHART':
      return section.chartKind ? CHART_LABELS[section.chartKind] : 'Chart';
    case 'TABLE':
      return section.reportName ?? 'Choose a report';
    case 'TEXT':
      return section.text?.trim() ? section.text.trim().slice(0, 60) : 'No text yet';
    default:
      return SECTION_LABELS[section.kind];
  }
}

/** "Cover, Figures, Chart, Table ×2, Text": the kinds in order of first use, counted */
export function sectionKindsText(sections: TemplateSection[]): string {
  const counts = new Map<SectionKind, number>();
  sections.forEach(s => counts.set(s.kind, (counts.get(s.kind) ?? 0) + 1));
  return [...counts.entries()].map(([kind, n]) => SECTION_LABELS[kind] + (n > 1 ? ` ×${n}` : '')).join(', ');
}

/** The section as the API stores it: the settings of its kind only */
export function sectionToApi(section: TemplateSection): TemplateSection {
  const s: TemplateSection = {kind: section.kind, heading: section.heading?.trim() || undefined};
  switch (section.kind) {
    case 'COVER':
      return {...s, subtitle: section.subtitle?.trim() || undefined, preparedFor: section.preparedFor?.trim() || undefined};
    case 'TEXT':
      return {...s, text: section.text};
    case 'TABLE':
      return {...s, reportId: section.reportId, newPage: !!section.newPage};
    case 'FIGURES':
      return {...s, reportId: section.reportId, tiles: (section.tiles ?? []).map(t => ({...t, label: t.label?.trim() || undefined}))};
    case 'CHART':
      return {...s, reportId: section.reportId, chartKind: section.chartKind, height: section.height,
        field: section.chartKind === 'EFFECTS' ? undefined : section.field || undefined};
  }
}

/** Placeholders in the text that aren't known ones, e.g. a typo the server would refuse */
export function unknownPlaceholders(text: string | undefined): string[] {
  const known = new Set(PLACEHOLDERS.map(p => p.name));
  const unknown: string[] = [];
  const pattern = /\{\{\s*([A-Za-z.]+)\s*}}/g;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text ?? '')) !== null) {
    if (!known.has(m[1])) {
      unknown.push(m[1]);
    }
  }
  return unknown;
}
