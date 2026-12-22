/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {DateRule} from '../../pma/data/report-views/report-view';

/** Custom reports phase 4: schedules that put a report's or a template's files on the SFTP server (/api/reports/schedules) */
export type ScheduleFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
export type ScheduleDayKind = 'CALENDAR' | 'BUSINESS';
export type ScheduleTargetKind = 'ACCOUNT' | 'PROFILE' | 'COMPOSITE';
export type ScheduleFormat = 'PDF' | 'XLSX';
export type RunStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'PARTIAL' | 'FAILED';
export type ItemStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

export interface ReportSchedule {
  scheduleId?: number;
  name: string;
  reportId?: number | null;
  templateId?: number | null;
  format: ScheduleFormat;
  targetKind: ScheduleTargetKind;
  targetId?: number | null;
  benchmarkId?: number | null;
  /** The schedule's own date rules, instead of the report's: both or neither */
  startDate?: DateRule | null;
  endDate?: DateRule | null;
  frequency: ScheduleFrequency;
  dayKind?: ScheduleDayKind | null;
  dayNo?: number | null;
  /** HH:mm */
  runTime: string;
  timeZone: string;
  sftpFolder: string;
  active: boolean;
  version?: number;

  // read only
  ownerId?: number;
  ownerName?: string;
  mine?: boolean;
  reportName?: string;
  reportType?: string;
  templateName?: string;
  targetCode?: string;
  targetName?: string;
  benchmarkCode?: string;
  benchmarkName?: string;
  ruleText?: string;
  remoteFolder?: string;
  nextRunAt?: string;
  lastRunId?: number;
  lastRunDate?: string;
  lastRunStatus?: RunStatus;
  lastRunAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ScheduleRun {
  runId: number;
  scheduleId: number;
  runDate: string;
  startDate?: string;
  endDate?: string;
  startedByKind: 'SCHEDULE' | 'MANUAL';
  startedByName?: string;
  status: RunStatus;
  message?: string;
  itemCount: number;
  doneCount: number;
  failedCount: number;
  runningCount: number;
  remoteFolder?: string;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string;
}

export interface ScheduleItem {
  itemId: number;
  accountId: number;
  accountCode?: string;
  accountName?: string;
  status: ItemStatus;
  documentId?: number;
  remotePath?: string;
  message?: string;
  attempts: number;
  updatedAt?: string;
}

export interface ScheduleSettings {
  server?: string;
  root: string;
}

export interface ConnectionTest {
  ok: boolean;
  message: string;
}

export const FREQUENCIES: { value: ScheduleFrequency; label: string }[] = [
  {value: 'DAILY', label: 'Every business day'},
  {value: 'WEEKLY', label: 'Weekly'},
  {value: 'MONTHLY', label: 'Monthly'},
  {value: 'QUARTERLY', label: 'Quarterly'}
];

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const TARGET_KINDS: { value: ScheduleTargetKind; label: string; hint: string }[] = [
  {value: 'ACCOUNT', label: 'An account', hint: 'One file'},
  {value: 'PROFILE', label: "A profile's accounts", hint: 'A file for each active account in the profile'},
  {value: 'COMPOSITE', label: "A composite's members", hint: "A file for each active member on the run's end date"}
];

export const TARGET_LABELS: Record<ScheduleTargetKind, string> = {ACCOUNT: 'Account', PROFILE: 'Profile', COMPOSITE: 'Composite'};

/** Time zones offered first; any IANA name may be typed */
export const COMMON_TIME_ZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Toronto',
  'Europe/London', 'Europe/Paris', 'Europe/Zurich', 'Asia/Hong_Kong', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Kolkata',
  'Australia/Sydney'];

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  QUEUED: 'Queued', RUNNING: 'Running', DONE: 'Done', PARTIAL: 'Some failed', FAILED: 'Failed'
};

export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {PENDING: 'Waiting', RUNNING: 'Running', DONE: 'Sent', FAILED: 'Failed'};

/** The badge class of a run or account status, as the Processor's */
export function statusBadge(status: RunStatus | ItemStatus | undefined): string {
  switch (status) {
    case 'DONE':
      return 'badge text-bg-success';
    case 'PARTIAL':
      return 'badge text-bg-warning';
    case 'FAILED':
      return 'badge text-bg-danger';
    case 'RUNNING':
      return 'badge text-bg-primary';
    default:
      return 'badge text-bg-secondary';
  }
}

export function isActiveRun(run: Pick<ScheduleRun, 'status'>): boolean {
  return run.status === 'QUEUED' || run.status === 'RUNNING';
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : ({1: 'st', 2: 'nd', 3: 'rd'} as Record<number, string>)[n % 10] ?? 'th';
  return n + suffix;
}

/** The rule in words, as the server says it: "On the 3rd business day of each month at 07:00 (Europe/London)" */
export function describeSchedule(s: Pick<ReportSchedule, 'frequency' | 'dayKind' | 'dayNo' | 'runTime' | 'timeZone'>): string {
  const at = ` at ${s.runTime || '…'} (${s.timeZone || '…'})`;
  switch (s.frequency) {
    case 'DAILY':
      return 'Every business day' + at;
    case 'WEEKLY':
      return `Every ${s.dayNo ? WEEKDAYS[s.dayNo - 1] : '…'}${at}`;
    default: {
      const period = s.frequency === 'MONTHLY' ? 'month' : 'quarter';
      const n = s.dayNo ?? 0;
      const day = s.dayKind === 'BUSINESS' ? `the ${n ? ordinal(n) : '…'} business day` : `day ${n || '…'}`;
      return `On ${day} of each ${period}${at}`;
    }
  }
}

/** What's wrong with the rule as typed, or '' (the server checks the same) */
export function ruleProblem(s: Pick<ReportSchedule, 'frequency' | 'dayKind' | 'dayNo' | 'runTime' | 'timeZone'>): string {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.runTime ?? '')) {
    return 'Give the time of day as HH:mm, e.g. 07:30.';
  }
  if (!s.timeZone?.trim()) {
    return 'Give the time zone.';
  }
  const n = s.dayNo ?? 0;
  if (s.frequency === 'WEEKLY' && (n < 1 || n > 7)) {
    return 'Pick the weekday.';
  }
  if (s.frequency === 'MONTHLY' || s.frequency === 'QUARTERLY') {
    if (s.dayKind === 'BUSINESS' && (n < 1 || n > 20)) {
      return 'The business day must be 1 to 20.';
    }
    if (s.dayKind !== 'BUSINESS' && (n < 1 || n > 31)) {
      return 'The day must be 1 to 31.';
    }
  }
  return '';
}

/** What's wrong with the folder, or '' (the server checks the same) */
export function folderProblem(folder: string): string {
  const parts = (folder ?? '').trim().replace(/^\/+|\/+$/g, '').split(/\/+/).filter(p => p !== '');
  if (!parts.length) {
    return 'Give the folder the files go to.';
  }
  if (parts.length > 3) {
    return 'The folder can be at most 3 levels deep.';
  }
  const bad = parts.find(p => !/^[A-Za-z0-9 ._-]{1,40}$/.test(p) || p === '.' || p === '..' || p.trim() !== p);
  return bad == null ? '' : `Folder names may only have letters, digits, spaces, '.', '_' and '-', up to 40 each: ${bad}`;
}

/** A folder name from a schedule's name, for a new schedule */
export function suggestFolder(name: string): string {
  const text = (name ?? '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  return text ? text.slice(0, 40) : 'reports';
}

/** The browser's time zone, else UTC */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
