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
