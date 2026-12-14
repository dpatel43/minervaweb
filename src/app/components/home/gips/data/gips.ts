/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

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

/** The firm as its GIPS reports describe it (/api/gips/firm); version is null until it is saved */
export interface GipsFirm {
  name: string | null;
  definition: string | null;
  complianceStatement: string | null;
  trademarkText: string | null;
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
