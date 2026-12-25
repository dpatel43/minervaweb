/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** Ops > Inbound Workflow: the API's shapes (/api/workflow) */

export type RunStatus = 'QUEUED' | 'RUNNING' | 'WAITING' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
/** LOAD and FINISH in every workflow; the steps between are the workflow type's own (PMA: ACCOUNTS, DEPENDANTS, COMPOSITES) */
export type StepCode = string;
export type StepStatus = 'PENDING' | 'RUNNING' | 'WAITING' | 'DONE' | 'PARTIAL' | 'FAILED' | 'SKIPPED';
export type FileState = 'RECEIVED' | 'LOADING' | 'LOADED' | 'REJECTED' | 'DUPLICATE';
export type AccountLevel = 'ACCOUNT' | 'BLEND' | 'FOF' | 'COMPOSITE';
export type AccountStatus = 'PENDING' | 'DAY' | 'MONTH_PENDING' | 'MONTH' | 'GIPS' | 'DONE' | 'FAILED' | 'SKIPPED';

/** The picker's value for every workflow type: runs and files of all types; nothing to upload or set */
export const ALL_WORKFLOWS = 'ALL';

/** The workflow type whose runs count accounts, blends and composites */
export const PMA_WORKFLOW = 'PMA';

/** A kind of workflow (GET /api/workflow/types): its steps in order and the files it loads */
export interface WorkflowType {
  code: string;
  name: string;
  defaultType: boolean;
  steps: { code: StepCode; label: string }[];
  fileTypes: WorkflowFileType[];
}

export interface WorkflowRun {
  runId: number;
  workflowType: string;
  workflowTypeName: string;
  batchName: string;
  source: 'FTP' | 'UPLOAD';
  status: RunStatus;
  currentStep: StepCode;
  currentStepLabel: string;
  stepsDone: number;
  stepsTotal: number;
  roundNo: number;
  cancelRequested: boolean;
  accountsTotal: number;
  accountsDone: number;
  accountsFailed: number;
  blends: number;
  fundsOfFunds: number;
  composites: number;
  rowsLoaded: number;
  rowsRejected: number;
  errorMessage: string | null;
  traceId: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string | null;
}

export interface WorkflowStep {
  code: StepCode;
  label: string;
  status: StepStatus;
  summary: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface WorkflowFile {
  fileId: number;
  workflowType: string;
  runId: number | null;
  batchName: string;
  fileName: string;
  entity: string | null;
  entityLabel: string | null;
  source: string;
  sizeBytes: number;
  checksum: string;
  state: FileState;
  rowsTotal: number;
  rowsLoaded: number;
  rowsRejected: number;
  errorMessage: string | null;
  receivedAt: string;
  loadedAt: string | null;
}

export interface WorkflowEvent {
  at: string;
  message: string;
}

export interface WorkflowCount {
  level: AccountLevel | null;
  name: string;
  count: number;
}

export interface WorkflowRunDetail {
  run: WorkflowRun;
  steps: WorkflowStep[];
  files: WorkflowFile[];
  /** Newest first */
  events: WorkflowEvent[];
  accountCounts: WorkflowCount[];
  rejectReasons: WorkflowCount[];
  canRetry: boolean;
  canCancel: boolean;
}

export interface WorkflowAccount {
  id: number;
  level: AccountLevel;
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: string;
  roundNo: number;
  fromDate: string;
  toDate: string;
  reason: string | null;
  status: AccountStatus;
  dayJobId: number | null;
  monthJobId: number | null;
  gipsJobId: number | null;
  errorMessage: string | null;
}

export interface WorkflowPage<T> {
  content: T[];
  totalElements: number;
  page: number;
  size: number;
}

export interface WorkflowSummary {
  /** The type the counts and polling are for; null: the counts are every type's, the polling the default type's */
  workflowType: string | null;
  activeRun: WorkflowRun | null;
  queued: number;
  succeededLast7Days: number;
  partialOrFailedLast7Days: number;
  pollEnabled: boolean;
  pollFolder: string;
  pollIntervalMinutes: number;
  lastPollAt: string | null;
  nextPollAt: string | null;
}

export interface WorkflowFileType {
  order: number;
  entity: string;
  label: string;
  filePattern: string;
  requiredColumns: string[];
  optionalColumns: string[];
  rule: string;
}

export interface WorkflowSettings {
  workflowType?: string;
  pollEnabled: boolean;
  pollIntervalMinutes: number;
  /** The host and port are shared by every workflow type (one FTP login); the rest is this type's */
  sftpHost: string;
  sftpPort: number;
  sftpFolder: string;
  failureRule: 'CONTINUE' | 'STOP';
  monthRuns: 'WORKFLOW' | 'MANUAL';
  /** PMA: check the recalculated accounts with the data quality rules in the run, or leave it to the Data Quality screen */
  dataQuality: 'WORKFLOW' | 'MANUAL';
  /** Read only: the deployment gives the FTP user and its password or key */
  credentialsConfigured?: boolean;
  sftpUser?: string | null;
  lastPollAt?: string | null;
  fileTypes?: WorkflowFileType[];
}

export interface ConnectionTest {
  ok: boolean;
  message: string;
  readyBatches: string[];
  filesWaiting: number;
}

export interface PollResult {
  message: string;
  runs: WorkflowRun[];
}

export const ACTIVE_STATUSES: RunStatus[] = ['QUEUED', 'RUNNING', 'WAITING'];

export function isActiveRun(run: WorkflowRun): boolean {
  return ACTIVE_STATUSES.includes(run.status);
}

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  QUEUED: 'Queued', RUNNING: 'Running', WAITING: 'Running', SUCCEEDED: 'Succeeded', PARTIAL: 'Partial', FAILED: 'Failed',
  CANCELLED: 'Cancelled'
};

/** Bootstrap badge colours by run, step, file or account status */
export function statusBadge(status: string): string {
  switch (status) {
    case 'SUCCEEDED':
    case 'DONE':
    case 'LOADED':
      return 'text-bg-success';
    case 'PARTIAL':
      return 'text-bg-warning';
    case 'FAILED':
    case 'REJECTED':
      return 'text-bg-danger';
    case 'RUNNING':
    case 'WAITING':
    case 'LOADING':
    case 'DAY':
    case 'MONTH':
    case 'MONTH_PENDING':
    case 'GIPS':
      return 'text-bg-primary';
    default:
      return 'text-bg-secondary';
  }
}

export const LEVEL_LABELS: Record<AccountLevel, string> = {
  ACCOUNT: 'Account', BLEND: 'Blended benchmark', FOF: 'Fund of funds', COMPOSITE: 'Composite'
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  PENDING: 'Waiting', DAY: 'Daily run', MONTH_PENDING: 'Daily done', MONTH: 'Monthly run', GIPS: 'Composite job', DONE: 'Done',
  FAILED: 'Failed', SKIPPED: 'Skipped'
};

/** e.g. "8.4 MB" */
export function fileSize(bytes: number): string {
  if (bytes < 1024) {
    return bytes + ' B';
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return (value < 10 ? value.toFixed(1) : Math.round(value)) + ' ' + units[unit];
}

/** "3 min", "1 h 12 min", from two ISO times (to = now when null) */
export function duration(from: string | null, to: string | null, now = Date.now()): string {
  if (!from) {
    return '';
  }
  const ms = (to ? Date.parse(to) : now) - Date.parse(from);
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 1) {
    return '< 1 min';
  }
  if (minutes < 60) {
    return minutes + ' min';
  }
  return Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min';
}

/** The prefix a file kind's name starts with: "positions_<batch>.csv" → "positions" */
export function filePrefix(fileType: WorkflowFileType): string {
  return fileType.filePattern.replace(/_<batch>\.csv$/i, '').toLowerCase();
}
