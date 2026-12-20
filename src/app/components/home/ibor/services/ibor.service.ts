/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {Page} from '../../../../models/page';
import {map} from 'rxjs/operators';
import {
  eventTerms, IborCorporateAction, IborEventAccount, IborKind, IborPageRequest, IborPositionRow, IborSearch, IborTotal,
  IborTransactionRow
} from '../data/ibor';

@Injectable({
  providedIn: 'root'
})
export class IborService {

  constructor(private httpService: HttpService) {
  }

  findPositions(search: IborSearch, request: IborPageRequest): Observable<Page<IborPositionRow>> {
    return this.httpService.get('/api/ibor/positions', IborService.params(search, request));
  }

  findTransactions(search: IborSearch, request: IborPageRequest): Observable<Page<IborTransactionRow>> {
    return this.httpService.get('/api/ibor/transactions', IborService.params(search, request));
  }

  /** Events newest ex-date first (the API's fixed order), each with its terms in words */
  findCorporateActions(search: IborSearch, request: IborPageRequest): Observable<Page<IborCorporateAction>> {
    return this.httpService.get('/api/ibor/corporate-actions', IborService.params(search, request))
      .pipe(map((page: Page<IborCorporateAction>) => ({...page, content: (page.content ?? []).map(withTerms)})));
  }

  findCorporateAction(id: number): Observable<IborCorporateAction> {
    return this.httpService.get(`/api/ibor/corporate-actions/${id}`).pipe(map(withTerms));
  }

  /** The event's legs added up per account, by account code */
  findCorporateActionAccounts(id: number, unbalancedOnly: boolean, page: number, size: number): Observable<Page<IborEventAccount>> {
    const params = new HttpParams().append('unbalancedOnly', String(unbalancedOnly)).append('page', String(page))
      .append('size', String(size));
    return this.httpService.get(`/api/ibor/corporate-actions/${id}/accounts`, params);
  }

  find(kind: IborKind, search: IborSearch, request: IborPageRequest)
    : Observable<Page<IborPositionRow | IborTransactionRow | IborCorporateAction>> {
    switch (kind) {
      case 'positions':
        return this.findPositions(search, request);
      case 'transactions':
        return this.findTransactions(search, request);
      default:
        return this.findCorporateActions(search, request);
    }
  }

  findTransactionTotals(search: IborSearch): Observable<IborTotal[]> {
    return this.httpService.get('/api/ibor/transactions/totals', IborService.params(search));
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: IborSearch, request?: IborPageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of ['accountId', 'startDate', 'endDate', 'securityText', 'corporateActionId'] as const) {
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

function withTerms(event: IborCorporateAction): IborCorporateAction {
  return {...event, termsText: eventTerms(event)};
}
