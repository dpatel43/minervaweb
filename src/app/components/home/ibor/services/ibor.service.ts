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
import {IborKind, IborPageRequest, IborPositionRow, IborSearch, IborTotal, IborTransactionRow} from '../data/ibor';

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

  find(kind: IborKind, search: IborSearch, request: IborPageRequest): Observable<Page<IborPositionRow | IborTransactionRow>> {
    return kind === 'positions' ? this.findPositions(search, request) : this.findTransactions(search, request);
  }

  findTransactionTotals(search: IborSearch): Observable<IborTotal[]> {
    return this.httpService.get('/api/ibor/transactions/totals', IborService.params(search));
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: IborSearch, request?: IborPageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of ['accountId', 'startDate', 'endDate', 'securityText'] as const) {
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
