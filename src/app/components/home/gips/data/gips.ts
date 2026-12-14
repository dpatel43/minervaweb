/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {CompositeAccount} from '../../accountmgmt/data/composite';

/** Dates are yyyy-MM-dd and times UTC ISO. A composite is calculated by whole months, so periods start on the 1st and end on a month's last day */

export type GipsJobStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';

/** A composite calculation (GET /api/gips/jobs), done a month at a time */
export interface GipsJob {
  jobId: number;
  compositeId: number | null;
  startDate: string;
  endDate: string;
  /** The last day of the last month finished; a retry carries on after it */
  calculatedTo: string | null;
  monthsTotal: number;
  monthsDone: number;
  rematch: boolean;
  reason: string | null;
  status: GipsJobStatus;
  cancelRequested: boolean;
  errorMessage: string | null;
  requestedBy: string | null;
  createdAt: string;
}

export interface GipsJobRequest {
  compositeId: number;
  startDate: string;
  endDate: string;
  /** Match the accounts again for months already built, with their attributes of today; needs a reason */
  rematch: boolean;
  reason: string | null;
}

export function isActive(job: GipsJob): boolean {
  return job.status === 'QUEUED' || job.status === 'RUNNING';
}

/** POST /api/gips/composites/members */
export interface CompositeMembersRequest {
  accountId: number;
  /** Any day of the month to show */
  asOfDate: string;
  /** true only those left out, false only those in, null both */
  excluded: boolean | null;
}

export type ExclusionReason = 'OVERRIDE' | 'NO_FULL_MONTH' | 'BELOW_MINIMUM' | 'CASH_FLOW';

/** An account that matches the rule, or is included by an exception; in the composite unless exclusion is set */
export interface CompositeMember {
  accountId: number;
  code: string;
  name: string;
  startDate: string;
  endDate: string | null;
  exclusion: ExclusionReason | null;
  exclusionLabel: string | null;
  /** BELOW_MINIMUM: the value and the minimum, in the composite's currency; CASH_FLOW: percent of the starting value */
  actual: number | null;
  limit: number | null;
  /** The exception that leaves it out, or brings it in */
  overrideId: number | null;
  overrideReason: string | null;
}

export type OverrideAction = 'INCLUDE' | 'EXCLUDE';

/** An exception to the membership rule (/api/gips/composites/{id}/overrides) */
export interface MemberOverride {
  overrideId: number;
  memberId: number;
  memberCode: string;
  memberName: string;
  action: OverrideAction;
  startDate: string;
  endDate: string | null;
  reason: string;
  createdBy: string | null;
  createdAt: string;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** Only right after adding or cancelling: the first month already built that has to be matched again */
  rematchFrom: string | null;
}

export interface NewMemberOverride {
  memberId: number;
  action: OverrideAction;
  startDate: string;
  endDate: string | null;
  reason: string;
}

export type ReturnPeriod = 'M' | 'Y';

/** POST /api/gips/composites/performance/returns and /versions: whole months within the dates; null dates have no limit */
export interface CompositePerformanceRequest {
  accountId: number;
  startDate: string | null;
  endDate: string | null;
  period: ReturnPeriod;
}

/** A composite's returns for a month, or a year linked from its months. Returns are fractions for the actual dates, never annualized */
export interface CompositeReturn {
  startDate: string;
  endDate: string;
  actualStartDate: string;
  actualEndDate: string;
  monthsLinked: number;
  grossReturn: number;
  /** null without a model fee */
  netReturn: number | null;
  modelFeePct: number | null;
  /** The benchmark's return over the same months; null without one. A year's names are in order when it changed */
  benchmarkName: string | null;
  benchmarkReturn: number | null;
  beginValue: number;
  netCashFlow: number;
  endValue: number;
  accounts: number;
  nonFeePayingValue: number;
  fullYearAccounts: number | null;
  dispersion: number | null;
  standardDeviation3Y: number | null;
  benchmarkStandardDeviation3Y: number | null;
  firmAssets: number | null;
  partOfFirmAssets: number | null;
  /** The accounts are being matched again and it isn't calculated from them yet */
  outdated: boolean;
  /** Months only, as the next ones */
  version: number | null;
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
  supersededAt: string | null;
}

/** One row of a GIPS report: a calendar year, or the part of one before or after a break. Returns are fractions, never annualized */
export interface ReportPeriod {
  year: number;
  startDate: string;
  endDate: string;
  /** The first day without accounts, when the composite had none right before startDate */
  breakStartDate: string | null;
  grossReturn: number;
  netReturn: number | null;
  benchmarkName: string | null;
  benchmarkReturn: number | null;
  standardDeviation3Y: number | null;
  benchmarkStandardDeviation3Y: number | null;
  /** At the year end, as the next ones; null for a period that ends before it, and for five or fewer */
  accounts: number | null;
  fiveOrFewerAccounts: boolean;
  compositeAssets: number | null;
  firmAssets: number | null;
  dispersion: number | null;
}

/** POST /api/gips/composites/report */
export interface CompositeReport {
  firmName: string | null;
  account: CompositeAccount;
  startDate: string;
  endDate: string;
  /** Something GIPS requires is missing: one of the checks is blocking */
  draft: boolean;
  checks: { message: string, blocking: boolean }[];
  periods: ReportPeriod[];
  /** Paragraphs in a text are separated by an empty line */
  disclosures: { title: string, text: string }[];
}

/** A report as given to a client, without the report itself. FIGURES_CHANGED: its table would be different now; texts don't count */
export interface IssuedReport {
  reportId: number;
  compositeId: number;
  startDate: string;
  endDate: string;
  recipient: string;
  comment: string | null;
  status: 'CURRENT' | 'FIGURES_CHANGED' | 'WITHDRAWN';
  issuedBy: string | null;
  issuedAt: string;
  withdrawnBy: string | null;
  withdrawnAt: string | null;
  withdrawReason: string | null;
}

/** PUT /api/gips/composites/{id}/issued-reports */
export interface NewIssuedReport {
  startDate: string;
  endDate: string;
  recipient: string;
  comment: string | null;
}

export const RECIPIENT_MAX_LENGTH = 200;
/** An issued report's comment, and why it is withdrawn */
export const ISSUED_TEXT_MAX_LENGTH = 500;

/** The firm as its GIPS reports describe it (/api/gips/firm); version is null until it is saved */
export interface GipsFirm {
  name: string | null;
  definition: string | null;
  /** Its reports then state it in GIPS's own words */
  claimsCompliance: boolean;
  verifiedFrom: string | null;
  verifiedTo: string | null;
  version: number | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

/** The firm's total assets on a 31 December (/api/gips/firm/assets) */
export interface FirmAssets {
  asOfDate: string;
  currency: string;
  totalAssets: number;
  accounts: number;
  /** Active accounts without a value that day, so not in the total */
  accountsWithoutValue: number;
  version: number;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
  supersededAt: string | null;
}

export interface FirmAssetsJobRequest {
  startDate: string;
  endDate: string;
  reason: string | null;
}

export type NoteTopic = 'REDEFINITION' | 'NAME_CHANGE' | 'BENCHMARK_CHANGE' | 'MINIMUM_SIZE_CHANGE' | 'CASH_FLOW_LIMIT_CHANGE'
  | 'ERROR_CORRECTION' | 'SIGNIFICANT_EVENT' | 'FEES' | 'TAXES' | 'LEVERAGE' | 'OTHER';

/** A note in the GIPS reports made within its dates (/api/gips/notes). Without compositeId it is the firm's, and in every report */
export interface GipsNote {
  noteId: number;
  compositeId: number | null;
  topic: NoteTopic;
  topicLabel: string;
  text: string;
  startDate: string;
  endDate: string | null;
  createdBy: string | null;
  createdAt: string;
  endedBy: string | null;
  endedAt: string | null;
}

export interface NewGipsNote {
  compositeId: number | null;
  topic: NoteTopic;
  text: string;
  startDate: string;
  endDate: string | null;
  /** The logged change it was offered for */
  eventId: number | null;
}

/** A logged change that may need a note, with a text for it */
export interface NoteSuggestion {
  eventId: number;
  topic: NoteTopic;
  topicLabel: string;
  text: string;
  reason: string | null;
  changedBy: string | null;
  changedAt: string;
}

export const NOTE_MAX_LENGTH = 2000;

/** In the order a report has them */
export const NOTE_TOPICS: { value: NoteTopic, label: string }[] = [
  {value: 'REDEFINITION', label: 'Redefinition'},
  {value: 'NAME_CHANGE', label: 'Name change'},
  {value: 'BENCHMARK_CHANGE', label: 'Benchmark change'},
  {value: 'MINIMUM_SIZE_CHANGE', label: 'Minimum size change'},
  {value: 'CASH_FLOW_LIMIT_CHANGE', label: 'Cash flow limit change'},
  {value: 'ERROR_CORRECTION', label: 'Corrected error'},
  {value: 'SIGNIFICANT_EVENT', label: 'Significant event'},
  {value: 'FEES', label: 'Fees and costs'},
  {value: 'TAXES', label: 'Withholding taxes'},
  {value: 'LEVERAGE', label: 'Leverage, derivatives and short positions'},
  {value: 'OTHER', label: 'Other'}
];

/** Months to match again, offered as a job after an exception changed */
export interface RematchSetup {
  from: string;
  reason: string;
}

export const REASON_MAX_LENGTH = 500;

/** Beside dates that have to be a month's first or last day */
export const MONTH_MESSAGES: [string, string][] = [
  ['monthStart', 'The first day of a month'],
  ['monthEnd', 'The last day of a month']
];
