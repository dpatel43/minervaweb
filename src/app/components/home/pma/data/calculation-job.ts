/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {CalculationPeriod} from "./calculation-request";

export type CalculationJobStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';

/** A processor run as a job (backend CalculationJobVO): calculated a calendar month at a time. Times are UTC ISO. */
export interface CalculationJob {
  jobId: number;
  accountId: number;
  accountName: string;
  period: CalculationPeriod;
  startDate: string;
  endDate: string;
  status: CalculationJobStatus;
  chunksTotal: number;
  chunksDone: number;
  /** First day of the month being calculated, while RUNNING */
  currentChunkStart?: string;
  /** Last day of the last finished month; a retry carries on after it */
  lastDoneDate?: string;
  cancelRequested: boolean;
  attempts: number;
  errorMessage?: string;
  traceId?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  updatedAt: string;
}

export function isActive(job: CalculationJob): boolean {
  return job.status === 'QUEUED' || job.status === 'RUNNING';
}
