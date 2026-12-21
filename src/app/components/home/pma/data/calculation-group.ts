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

/** A multi-account Processor run */
export interface CalculationGroup {
  groupId: number;
  periods: CalculationPeriod[];
  startDate: string;
  endDate: string;
  accountsRequested: number;
  accountsSkipped: number;
  /** How many of its jobs are in each status */
  statusCounts: Partial<Record<CalculationJobStatus, number>>;
  /** Only when the group is read on its own, not in the recent list */
  jobs?: CalculationJob[];
  /** Only in the submit's answer */
  skipped?: SkippedAccount[];
  createdAt: string;
}

export function groupJobCount(group: CalculationGroup): number {
  return Object.values(group.statusCounts ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
}

export function isGroupActive(group: CalculationGroup): boolean {
  const counts = group.statusCounts ?? {};
  return !!(counts.WAITING || counts.QUEUED || counts.RUNNING);
}
