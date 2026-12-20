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
  /** Only this corporate action's legs (transactions) */
  corporateActionId?: number;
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
  /** A corporate action leg's event; null on other transactions */
  corporateActionId?: number | null;
  eventId?: string | null;
  eventKind?: string | null;
}

/**
 * A corporate action event (backend migration 083). terms says which terms its kind uses: RATIO (ratioFrom old
 * shares give ratioTo new ones), CASH (cashPerShare) or PRICE (per 100 of face); the others are null.
 */
export interface IborCorporateAction {
  corporateActionId: number;
  eventId: string;
  kindCode: string;
  kindName: string;
  terms: 'RATIO' | 'CASH' | 'PRICE';
  exDate: string;
  securityId: number;
  securityName: string;
  ticker: string;
  newSecurityId: number | null;
  newSecurityName: string | null;
  newTicker: string | null;
  ratioFrom: number | null;
  ratioTo: number | null;
  cashPerShare: number | null;
  price: number | null;
  description: string | null;
  /** Added by the UI: the terms in words (eventTerms) */
  termsText?: string;
}

/** One account's legs of an event, added up as the calculation counts them */
export interface IborEventAccount {
  accountId: number;
  accountCode: string;
  accountName: string;
  valueOut: number;
  valueIn: number;
  net: number;
  balanced: boolean;
  legs: number;
}

/**
 * An event's terms in words, e.g. "0.54339485 FDXF per FDX share", "1 new share for every 2 old",
 * "$25.5 cash per share", "Paid at 100 per 100 of face".
 */
export function eventTerms(event: IborCorporateAction): string {
  const n = (value: number | null) => value === null || value === undefined ? '' : String(value);
  switch (event.terms) {
    case 'RATIO':
      if (event.newTicker) {
        const per = event.ratioFrom === 1 ? `per ${event.ticker} share` : `per ${n(event.ratioFrom)} ${event.ticker} shares`;
        return `${n(event.ratioTo)} ${event.newTicker} ${per}`;
      }
      return `${n(event.ratioTo)} shares for every ${n(event.ratioFrom)}`;
    case 'CASH':
      return `${n(event.cashPerShare)} cash per share`;
    case 'PRICE':
      return `Paid at ${n(event.price)} per 100 of face`;
    default:
      return '';
  }
}

export type IborKind = 'positions' | 'transactions' | 'corporateActions';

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
  /**
   * Set when the event panel opened an account's legs: the Transactions grid shows only this corporate action's
   * legs (eventLabel names it) until the user clears it.
   */
  corporateActionId?: number;
  eventLabel?: string;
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
