/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {map} from 'rxjs/operators';
import {HttpService} from '../../../../services/http.service';
import {CacheService} from '../../../../services/cache.service';
import {CacheResult} from '../../../../models/cache-result';
import {Page} from '../../../../models/page';
import {ACCOUNT_SEARCH_KEYS, AccountDetail, AccountOption, AccountPageRequest, AccountRow, AccountSearch} from '../data/account';

@Injectable({
  providedIn: 'root'
})
export class AccountService {

  constructor(private httpService: HttpService, private cacheService: CacheService) {
  }

  findAccounts(search: AccountSearch, request: AccountPageRequest): Observable<Page<AccountRow>> {
    return this.httpService.get('/api/accounts', AccountService.params(search, request));
  }

  findAccount(accountId: number): Observable<AccountDetail> {
    return this.httpService.get(`/api/accounts/${accountId}`);
  }

  /** Creates a new account (id 0) with PUT, or saves an existing one with POST, as the app's other screens do */
  saveAccount(account: AccountDetail): Observable<AccountDetail> {
    return account.accountId
      ? this.httpService.post(`/api/accounts/${account.accountId}`, account)
      : this.httpService.put('/api/accounts', account);
  }

  findAccountTypes(): Observable<AccountOption[]> {
    return this.httpService.get('/api/accounts/types').pipe(
      map((types: { accountTypeId: string, name: string }[]) => (types ?? []).map(t => ({id: t.accountTypeId, name: t.name}))));
  }

  /** A TBLS_STATICCODE group as dropdown choices */
  findCodes(codeGroup: string): Observable<AccountOption[]> {
    return this.cacheService.findStaticCodes(codeGroup).pipe(
      map((codes: CacheResult<string>[]) => (codes ?? []).map(c => ({id: c.id.trim(), name: c.displayValue}))));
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
