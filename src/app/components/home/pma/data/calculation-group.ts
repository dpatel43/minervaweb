/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {CalculationPeriod} from "./calculation-request";
import {CalculationJob, CalculationJobStatus} from "./calculation-job";

/** An account a multi-account run left out, and the active job it already had */
export interface SkippedAccount {
  accountId: number;
  accountName: string;
  activeJobId: number;
  /** e.g. "already has a Daily run running (job 99, 2026-01-15 to 2026-03-10)" */
  reason: string;
}

/**
 * How far a group's job creation is. A group of chosen accounts is CREATED at once; a profile's group creates its
 * jobs in the background (CREATING), and CANCELLING cancels them in the background too.
 */
export type CalculationGroupStatus = 'CREATING' | 'CREATED' | 'CANCELLING' | 'CANCELLED' | 'FAILED';

/** A Processor run for chosen accounts, or for every account of one profile */
export interface CalculationGroup {
  groupId: number;
  periods: CalculationPeriod[];
  startDate: string;
  endDate: string;
  /** The accounts chosen, or the profile's accounts when it was submitted */
  accountsRequested: number;
  accountsSkipped: number;
  /** The profile whose accounts the run calculates, for that profile only; absent for chosen accounts */
  profileId?: number;
  profileName?: string;
  status?: CalculationGroupStatus;
  /** Accounts the job creation has gone through so far */
  accountsDone?: number;
  /** The latest accounts skipped and why: a profile's run keeps only their number and these */
  skippedNote?: string;
  /** Why the job creation stopped, when FAILED */
  errorMessage?: string;
  /** How many of its jobs are in each status */
  statusCounts: Partial<Record<CalculationJobStatus, number>>;
  /** Only when the group is read on its own, not in the recent list: one page of them, by job id */
  jobs?: CalculationJob[];
  /** Only in the submit's answer */
  skipped?: SkippedAccount[];
  createdAt: string;
}

export function groupJobCount(group: CalculationGroup): number {
  return Object.values(group.statusCounts ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
}

/** Jobs still to finish, or jobs still being created or cancelled */
export function isGroupActive(group: CalculationGroup): boolean {
  const counts = group.statusCounts ?? {};
  return group.status === 'CREATING' || group.status === 'CANCELLING'
    || !!(counts.WAITING || counts.QUEUED || counts.RUNNING);
}

/** Jobs to a page when a group is expanded, as the backend's default */
export const GROUP_PAGE_SIZE = 400;
