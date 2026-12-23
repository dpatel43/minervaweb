/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SecurityClassification} from './classification';

/** One row of the security list (GET /api/securities) */
export interface SecurityRow {
  securityId: number;
  ticker: string;
  securityName: string;
  securityTypeId: number;
  securityTypeName: string;
  /** Null when the security has no GICS sector */
  sectorCode: string | null;
  sectorName: string | null;
  countryId: number;
  countryName: string;
  currencyId: number;
  currencyCode: string;
  currencyName: string;
  active: boolean;
  /** ISO local date-time, e.g. 2026-11-29T14:57:26 */
  lastModifiedDate: string | null;
}

export type SecurityStatus = 'active' | 'inactive' | 'all';

/** The filter bar's search; an unset field is no condition */
export interface SecuritySearch {
  text?: string;
  securityTypeId?: number;
  sectorCode?: string;
  countryId?: number;
  currencyId?: number;
  status?: SecurityStatus;
}

export const SECURITY_SEARCH_KEYS = ['text', 'securityTypeId', 'sectorCode', 'countryId', 'currencyId', 'status'] as const;

export interface SecurityPageRequest {
  page: number;
  size: number;
  /** A row field name, or '' for the API's default (name) */
  sort: string;
  direction: 'asc' | 'desc' | '';
}

/** A security type; only editable ones can be set (Currency is a system type) */
export interface SecurityTypeOption {
  securityTypeId: number;
  /** COM, BOND, CURRENCY...: what the form tells types apart by */
  alias: string;
  name: string;
  editable: boolean;
}

/** A GICS sector, e.g. 45 Information Technology */
export interface SectorOption {
  code: string;
  name: string;
}

/** One security as the detail form edits it (GET/PUT/POST /api/securities) */
export interface SecurityDetail {
  /** 0 for a new security */
  securityId: number;
  ticker: string;
  securityName: string;
  securityTypeId: number;
  /** '' or null for no GICS sector */
  sectorCode: string | null;
  sectorName?: string | null;
  countryId: number;
  countryName?: string | null;
  currencyId: number;
  currencyName?: string | null;
  active: boolean;
  /** ISO local date-times; the API fills them in */
  createDate?: string | null;
  /** Sent back on save as loaded, so the API can tell whether someone else saved since */
  lastModifiedDate?: string | null;
  /** A bond's terms: required for type Bond, null for every other type */
  bond?: BondTerms | null;
  /**
   * The security's code in each classification scheme. Sent: exactly these codes are set (sectorCode is then ignored);
   * schemes left out keep theirs.
   */
  classifications?: SecurityClassification[] | null;
}

/** The security type whose securities have bond terms */
export const BOND_TYPE_ALIAS = 'BOND';

/** A bond's terms; dates are yyyy-MM-dd */
export interface BondTerms {
  /** Annual rate in percent of face: 4.25 is 4.25% */
  couponRate: number;
  /** Coupons a year: 0 (zero coupon), 1, 2, 4 or 12 */
  couponFrequency: number;
  dayCount: string;
  issueDate: string;
  /** Only when the first coupon isn't the regular date after the issue date (a long first coupon) */
  firstCouponDate: string | null;
  maturityDate: string;
}

export const COUPON_FREQUENCIES: {value: number; label: string}[] = [
  {value: 2, label: 'Semi-annual (2)'},
  {value: 1, label: 'Annual (1)'},
  {value: 4, label: 'Quarterly (4)'},
  {value: 12, label: 'Monthly (12)'},
  {value: 0, label: 'Zero coupon (0)'}
];

/** The accrual conventions the API knows; ACT/ACT is the US Treasury one */
export const DAY_COUNTS = ['ACT/ACT'];

/** One coupon (GET /api/securities/{id}/coupons): amount per 100 of face */
export interface Coupon {
  accrualStart: string;
  paymentDate: string;
  amount: number;
}

/** Tickers are set once (feeds find securities by them): capitals, digits and . & _ -, as in BRK.B or 0700.HK */
export const TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.&_-]{0,19}$/;
/** TBLM_SECURITY.NAME */
export const SECURITY_NAME_MAX_LENGTH = 255;
