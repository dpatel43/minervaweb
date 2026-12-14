/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** The composite's account, read only here: its style, asset type and region are the membership rule */
export interface CompositeAccount {
  accountId: number;
  code: string;
  name: string;
  styleId: string;
  styleName: string;
  assetId: string;
  assetName: string;
  regionId: string;
  regionName: string;
  currencyName: string | null;
  benchmarkName: string | null;
  inceptionDate: string | null;
  active: boolean;
}

/**
 * A composite's GIPS settings (GET/POST /api/gips/composites/{accountId}). Dates are yyyy-MM-dd. Until they are saved
 * the first time, version is null and no monthly job can run.
 */
export interface CompositeSettings {
  /** The day the firm first grouped these accounts */
  creationDate: string | null;
  description: string | null;
  /** In the composite's currency; null: no minimum */
  minAssets: number | null;
  /** Percent of an account's beginning value; null: no limit */
  cashFlowLimitPct: number | null;
  benchmarkDescription: string | null;
  feeSchedule: string | null;
  /** Why no benchmark fits it; its report says so when it has no benchmark return */
  noBenchmarkReason: string | null;
  /** The period the firm's verifier examined its performance for; both null when not examined */
  examinedFrom: string | null;
  examinedTo: string | null;
  /** Sent back on save as loaded, so the API can tell whether someone else saved since */
  version: number | null;
  /** Read only */
  account?: CompositeAccount;
  /** Read only: the first and last day its members are built for; null before the first job */
  membersFrom?: string | null;
  membersTo?: string | null;
  /** Read only: the first day whose members don't follow a changed exception until they are matched again; null when all do */
  rematchFrom?: string | null;
  rematchReason?: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export const COMPOSITE_TEXT_MAX_LENGTH = 2000;

/** An account's yearly model fee from one month on, until its next one starts (/api/accounts/{id}/model-fees) */
export interface ModelFee {
  modelFeeId?: number;
  /** yyyy-MM-dd, the first day of a month; set once */
  effectiveFrom: string;
  /** Percent a year: 0.75 is 0.75% */
  annualRatePct: number;
  reason: string | null;
  /** Sent back on save and remove as loaded */
  version?: number;
}

/** As in the API: a higher rate is far more likely a typing mistake */
export const MODEL_FEE_MAX_RATE = 10;
export const MODEL_FEE_REASON_MAX_LENGTH = 500;
