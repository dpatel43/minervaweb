/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/**
 * Search for positions or transactions (GET /api/ibor/positions | transactions); paging and sort go alongside.
 * Every field is optional: one that's left out doesn't filter.
 */
export interface IborSearch {
  accountId?: number;
  /** yyyy-MM-dd, inclusive */
  startDate?: string;
  endDate?: string;
  /** Only securities whose name, ticker or id contains this text */
  securityText?: string;
}

/** Spring Data page request: zero-based page; sort is a row field name, empty for the default (newest trade date first) */
export interface IborPageRequest {
  page: number;
  size: number;
  sort?: string;
  direction?: 'asc' | 'desc' | '';
}

/** Amount and count of one transaction type over every matching transaction */
export interface IborTotal {
  label: string;
  amount: number;
  count: number;
}

export interface IborPositionRow {
  positionId: number;
  tradeDate: string;
  securityId: number;
  accountId: number;
  accountName: string;
  securityName: string;
  ticker: string;
  longShortCode: string;
  quantity: number;
  marketValue: number;
  accruedIncome: number;
  exposure: number;
}

export interface IborTransactionRow {
  transactionId: number;
  tradeDate: string;
  securityId: number;
  accountId: number;
  accountName: string;
  securityName: string;
  ticker: string;
  longShortCode: string;
  transactionTypeCode: string;
  quantity: number;
  amount: number;
  externalId: string;
}

export type IborKind = 'positions' | 'transactions';

/** What the filter bar picked, each part optional; the grids add paging, sort and the security filter */
export interface IborSelection {
  accountId?: number;
  accountName?: string;
  /** yyyy-MM-dd */
  startDate?: string;
  endDate?: string;
  /**
   * Set when another screen opened the workspace for a security (IborLinkService): the grids put it in their
   * security filter. Left out on a plain Retrieve, so each grid keeps what the user typed.
   */
  securityText?: string;
}

/** The selection's account, for messages and exports */
export function selectionAccountLabel(selection: IborSelection): string {
  return selection.accountId ? (selection.accountName ?? String(selection.accountId)) : 'All accounts';
}

/** The selection's dates, for messages and exports; the formatter turns yyyy-MM-dd into what the user reads */
export function selectionDatesLabel(selection: IborSelection, format: (date: string) => string = date => date): string {
  const {startDate, endDate} = selection;
  if (startDate && endDate) {
    return `${format(startDate)} to ${format(endDate)}`;
  }
  if (startDate) {
    return `From ${format(startDate)}`;
  }
  return endDate ? `Up to ${format(endDate)}` : 'All dates';
}
