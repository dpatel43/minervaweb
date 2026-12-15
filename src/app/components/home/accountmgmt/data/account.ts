/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** One row of the account list (GET /api/accounts) */
export interface AccountRow {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountTypeId: string;
  accountTypeName: string;
  /** e.g. BLEND for a blended benchmark (an Index); null for an ordinary account */
  subTypeCode?: string | null;
  subTypeName?: string | null;
  styleId: string;
  styleName: string;
  assetId: string;
  assetName: string;
  regionId: string;
  regionName: string;
  returnTypeCode: string;
  returnTypeName: string;
  calculationMethod: string;
  currencyId: number;
  currencyName: string | null;
  active: boolean;
  /** yyyy-MM-dd: returns are persisted for periods ending on or after it; null persists every date */
  perfInceptionDate: string | null;
  /** ISO local date-time, e.g. 2026-11-29T14:57:27 */
  lastModifiedDate: string | null;
}

export type AccountStatus = 'active' | 'inactive' | 'all';

/** The filter bar's search; an unset field is no condition */
export interface AccountSearch {
  text?: string;
  accountTypeId?: string;
  styleId?: string;
  assetId?: string;
  regionId?: string;
  currencyId?: number;
  status?: AccountStatus;
}

export interface AccountPageRequest {
  page: number;
  size: number;
  /** A row field name, or '' for the API's default (account code) */
  sort: string;
  direction: 'asc' | 'desc' | '';
}

/** A dropdown choice: an account type or a static code */
export interface AccountOption {
  id: string;
  name: string;
  /** An account type's sub-types, e.g. Blended Benchmark for Index; absent or empty for most */
  subTypes?: AccountOption[];
}

/** TBLS_STATICCODE groups behind the account's codes */
export const STYLE_CODE_GROUP = 'ACCT_STYLE';
export const ASSET_CODE_GROUP = 'ASSET_TYPE';
export const REGION_CODE_GROUP = 'REGIONS';

export const ACCOUNT_SEARCH_KEYS = ['text', 'accountTypeId', 'styleId', 'assetId', 'regionId', 'currencyId', 'status'] as const;

/** One account as the detail form edits it (GET/PUT/POST /api/accounts) */
export interface AccountDetail {
  /** 0 for a new account */
  accountId: number;
  accountCode: string;
  accountName: string;
  accountTypeId: string;
  /**
   * A kind of the type, e.g. BLEND (a blended benchmark) for an Index; null for an ordinary account. Set on create and
   * never changed: on update, null keeps the stored one
   */
  subTypeCode?: string | null;
  styleId: string;
  assetId: string;
  regionId: string;
  returnTypeCode: string;
  currencyId: number;
  currencyName?: string | null;
  active: boolean;
  /** yyyy-MM-dd: returns are persisted for periods ending on or after it; null persists every date */
  perfInceptionDate: string | null;
  /** The Index account it is compared with by default. On save, null keeps the stored one and 0 removes it */
  defaultBenchmarkId?: number | null;
  /** Read only */
  defaultBenchmarkName?: string | null;
  /** Whether the manager runs it freely; only such a Fund can be in a composite. On save, null keeps the stored value */
  discretionary?: boolean | null;
  /** Whether it pays a management fee. On save, null keeps the stored value */
  feePaying?: boolean | null;
  /** ISO local date-times; the API fills them in */
  createDate?: string | null;
  /** Sent back on save as loaded, so the API can tell whether someone else saved since */
  lastModifiedDate?: string | null;
  /** Read only: a fund of funds' membership periods */
  memberCount?: number;
  /** Read only: the account's membership periods in funds of funds and composites, at any time */
  memberOfCount?: number;
}

export const FUND_TYPE = 'ACTY01';
export const FUND_OF_FUNDS_TYPE = 'ACTY02';
/** A GIPS composite: its style, asset type and region are the rule its members are found by. It is one from the start and stays one */
export const COMPOSITE_TYPE = 'ACTY03';
export const INDEX_TYPE = 'INDEX';
/** An Index made of other Indexes with weights; it has no holdings of its own */
export const BLEND_SUB_TYPE = 'BLEND';
/** Types an account can change between; a new one can be a Composite too */
export const EDITABLE_ACCOUNT_TYPES = [FUND_TYPE, INDEX_TYPE, FUND_OF_FUNDS_TYPE];
export const RETURN_TYPE_CODE_GROUP = 'RETURN_TYPE';
/** Codes are set once: feeds find accounts by code */
export const ACCOUNT_CODE_PATTERN = /^[A-Z0-9_]{1,20}$/;
export const ACCOUNT_NAME_MAX_LENGTH = 40;

/**
 * One fund of funds membership period (GET /api/accounts/{id}/members and /member-of), with the account on the
 * other side: the member Fund in a fund of funds' list, the fund of funds or composite in a Fund's "member of" list.
 * Dates are yyyy-MM-dd and inclusive; a null end date means the member is still in.
 */
export interface AccountMember {
  configId: number;
  accountId: number;
  accountCode: string;
  accountName: string;
  startDate: string;
  endDate: string | null;
}

/** POST /api/accounts/{id}/members: applied as one change; dates are yyyy-MM-dd */
export interface AccountMembersChange {
  add?: { childAccountId: number, startDate: string, endDate: string | null }[];
  update?: { configId: number, startDate: string, endDate: string | null }[];
  remove?: number[];
}

export interface AccountMembersChanged {
  added: number;
  updated: number;
  removed: number;
  memberCount: number;
}

/** A currency a user can pick (GET /api/currencies) */
export interface CurrencyOption {
  currencyId: number;
  code: string;
  name: string;
}
