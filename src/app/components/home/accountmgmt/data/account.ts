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
  styleId: string;
  assetId: string;
  regionId: string;
  returnTypeCode: string;
  currencyId: number;
  currencyName?: string | null;
  active: boolean;
  /** yyyy-MM-dd: returns are persisted for periods ending on or after it; null persists every date */
  perfInceptionDate: string | null;
  /** ISO local date-times; the API fills them in */
  createDate?: string | null;
  /** Sent back on save as loaded, so the API can tell whether someone else saved since */
  lastModifiedDate?: string | null;
}

/** Types the detail form can set; Composite and Fund of funds need child accounts, which can't be edited yet */
export const EDITABLE_ACCOUNT_TYPES = ['ACTY01', 'INDEX'];
export const RETURN_TYPE_CODE_GROUP = 'RETURN_TYPE';
/** Codes are set once: feeds find accounts by code */
export const ACCOUNT_CODE_PATTERN = /^[A-Z0-9_]{1,20}$/;
export const ACCOUNT_NAME_MAX_LENGTH = 40;
