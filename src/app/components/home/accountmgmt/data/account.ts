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
