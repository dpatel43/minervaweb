/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpContext, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {map} from 'rxjs/operators';
import {HttpService} from '../../../../services/http.service';
import {CacheService} from '../../../../services/cache.service';
import {CacheResult} from '../../../../models/cache-result';
import {Page} from '../../../../models/page';
import {
  ACCOUNT_SEARCH_KEYS, AccountDetail, AccountMember, AccountMembersChange, AccountMembersChanged, AccountOption,
  AccountPageRequest, AccountRow, AccountSearch, AccountStatus, COMPOSITE_TYPE, CurrencyOption,
  FUND_TYPE, INDEX_TYPE
} from '../data/account';

@Injectable({
  providedIn: 'root'
})
export class AccountService {

  constructor(private httpService: HttpService, private cacheService: CacheService) {
  }

  findAccounts(search: AccountSearch, request: AccountPageRequest): Observable<Page<AccountRow>> {
    return this.httpService.get('/api/accounts', AccountService.params(search, request));
  }

  findAccount(accountId: number, context?: HttpContext): Observable<AccountDetail> {
    return this.httpService.get(`/api/accounts/${accountId}`, undefined, context);
  }

  /** Creates a new account (id 0) with PUT, or saves an existing one with POST, as the app's other screens do */
  saveAccount(account: AccountDetail): Observable<AccountDetail> {
    return account.accountId
      ? this.httpService.post(`/api/accounts/${account.accountId}`, account)
      : this.httpService.put('/api/accounts', account);
  }

  findAccountTypes(): Observable<AccountOption[]> {
    return this.httpService.get('/api/accounts/types').pipe(
      map((types: { accountTypeId: string, name: string, subTypes?: { subTypeCode: string, name: string }[] }[]) =>
        (types ?? []).map(t => ({
          id: t.accountTypeId, name: t.name,
          subTypes: (t.subTypes ?? []).map(st => ({id: st.subTypeCode, name: st.name}))
        }))));
  }

  /** A TBLS_STATICCODE group as dropdown choices */
  findCodes(codeGroup: string): Observable<AccountOption[]> {
    return this.cacheService.findStaticCodes(codeGroup).pipe(
      map((codes: CacheResult<string>[]) => (codes ?? []).map(c => ({id: c.id.trim(), name: c.displayValue}))));
  }

  /** One page of a fund of funds' membership periods; text matches part of a member's code or name */
  findMembers(accountId: number, text: string, page: number, size: number): Observable<Page<AccountMember>> {
    let params = new HttpParams().append('page', String(page)).append('size', String(size));
    if (text?.trim()) {
      params = params.append('text', text.trim());
    }
    return this.httpService.get(`/api/accounts/${accountId}/members`, params);
  }

  /** Adds, re-dates and removes membership periods as one change */
  changeMembers(accountId: number, change: AccountMembersChange): Observable<AccountMembersChanged> {
    return this.httpService.post(`/api/accounts/${accountId}/members`, change);
  }

  /** One page of the funds of funds and composites an account is, or was, a member of */
  findMemberOf(accountId: number, page: number, size: number): Observable<Page<AccountMember>> {
    return this.httpService.get(`/api/accounts/${accountId}/member-of`,
      new HttpParams().append('page', String(page)).append('size', String(size)));
  }

  /** Active Fund accounts matching the text, as picker suggestions ("CODE · Name"); only Funds can be members */
  findFunds(text: string): Observable<CacheResult<number>[]> {
    return this.suggest(text, FUND_TYPE);
  }

  /** Active Index accounts matching the text, as picker suggestions; only an Index can be a default benchmark */
  findIndexes(text: string): Observable<CacheResult<number>[]> {
    return this.suggest(text, INDEX_TYPE);
  }

  /**
   * Active plain Index accounts matching the text, as picker suggestions: what a blend can hold. A blend can't hold
   * another blend, nor itself (excludeId)
   */
  findPlainIndexes(text: string, excludeId = 0): Observable<CacheResult<number>[]> {
    const search: AccountSearch = {text: text?.trim() || undefined, accountTypeId: INDEX_TYPE, status: 'active'};
    return this.findAccounts(search, {page: 0, size: 20, sort: '', direction: ''}).pipe(
      map(page => (page?.content ?? []).filter(a => !a.subTypeCode && a.accountId !== excludeId)
        .map(a => ({id: a.accountId, displayValue: `${a.accountCode?.trim()} · ${a.accountName}`}))));
  }

  /** Composites matching the text, inactive ones too: their history is still reported */
  findComposites(text: string): Observable<CacheResult<number>[]> {
    return this.suggest(text, COMPOSITE_TYPE, 'all');
  }

  /** Funds matching the text, closed ones too: a composite keeps them for the months they were open */
  findAllFunds(text: string): Observable<CacheResult<number>[]> {
    return this.suggest(text, FUND_TYPE, 'all');
  }

  private suggest(text: string, accountTypeId: string, status: AccountStatus = 'active'): Observable<CacheResult<number>[]> {
    const search: AccountSearch = {text: text?.trim() || undefined, accountTypeId, status};
    return this.findAccounts(search, {page: 0, size: 20, sort: '', direction: ''}).pipe(
      map(page => (page?.content ?? []).map(a => ({id: a.accountId, displayValue: `${a.accountCode?.trim()} · ${a.accountName}`}))));
  }

  /** Every currency a user can pick, by code */
  findCurrencies(): Observable<CurrencyOption[]> {
    return this.httpService.get('/api/currencies');
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: AccountSearch, request?: AccountPageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of ACCOUNT_SEARCH_KEYS) {
      const value = search[key];
      if (value !== undefined && value !== null && value !== '') {
        params = params.append(key, String(value));
      }
    }
    if (request) {
      params = params.append('page', String(request.page)).append('size', String(request.size));
      if (request.sort && request.direction) {
        params = params.append('sort', `${request.sort},${request.direction}`);
      }
    }
    return params;
  }
}
