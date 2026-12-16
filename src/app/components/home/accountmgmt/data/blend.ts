/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** How often a blend goes back to its target weights */
export type RebalanceFrequency = 'DAILY' | 'MONTHLY' | 'QUARTERLY';

export const REBALANCE_FREQUENCIES: { id: RebalanceFrequency, name: string }[] = [
  {id: 'DAILY', name: 'Daily'},
  {id: 'MONTHLY', name: 'Monthly'},
  {id: 'QUARTERLY', name: 'Quarterly'}
];

/** One Index in a blend version; on save only indexAccountId and weightPct are read */
export interface BlendStructure {
  indexAccountId: number;
  indexCode?: string | null;
  indexName?: string | null;
  /** In percent, up to 4 decimals; a version's weights add up to exactly 100 */
  weightPct: number;
}

/** One dated version; on save only startDate and structure are read */
export interface BlendVersion {
  blendVersionId?: number | null;
  /** yyyy-MM-dd */
  startDate: string;
  /** Read only: the day before the next version starts; null for the latest */
  endDate?: string | null;
  /** Read only: it starts on or before the blend's last return date, so it can't change */
  locked?: boolean;
  structure: BlendStructure[];
}

/** A blended benchmark's definition (GET/POST /api/blends/{accountId}), saved whole */
export interface Blend {
  accountId?: number;
  accountCode?: string;
  accountName?: string;
  /** null until first saved */
  rebalanceFrequency: RebalanceFrequency | null;
  /** Read only: the last return date; the frequency and versions up to it are locked. null when it has no returns */
  lockedThrough?: string | null;
  versions: BlendVersion[];
  /** As loaded; null when never saved */
  version: number | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

/** Weights have at most 4 decimals */
export const WEIGHT_DECIMALS = 4;

/** A blend version an Index is in, with its weight there */
export interface BlendUse {
  blendAccountId: number;
  blendCode: string;
  blendName: string;
  blendActive: boolean;
  startDate: string;
  /** null while the version is in force */
  endDate: string | null;
  weightPct: number;
}

/** Why a blend rebalanced on a date */
export type RebalanceReason = 'START' | 'NEW_VERSION' | 'SCHEDULED';

/** One Index at a rebalance: weights in percent */
export interface BlendRebalanceIndex {
  indexAccountId: number;
  indexCode: string;
  indexName: string | null;
  /** 0 for an Index the new version dropped */
  targetPct: number;
  /** null on the blend's first date */
  driftedPct: number | null;
}

/** One rebalance of a blend (GET /api/blends/{accountId}/rebalances, newest first) */
export interface BlendRebalance {
  rebalanceDate: string;
  reason: RebalanceReason;
  versionStartDate: string | null;
  /** In the blend's base currency, at the previous close (the notional on its first date) */
  blendValue: number;
  indexes: BlendRebalanceIndex[];
}
