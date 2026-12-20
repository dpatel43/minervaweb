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
import {ownErrorHandling} from '../../../../services/api-error';
import {TransactionType, TransactionTypeOptions} from '../data/transaction-type';

const API = '/api/transaction-types';

/** Transaction types; the screens show the errors themselves */
@Injectable({
  providedIn: 'root'
})
export class TransactionTypeService {

  constructor(private httpService: HttpService) {
  }

  /** Every type, inactive ones too: they are few */
  findTypes(): Observable<TransactionType[]> {
    return this.httpService.get(API, new HttpParams().set('includeInactive', 'true'), ownErrorHandling());
  }

  findType(code: string): Observable<TransactionType> {
    return this.httpService.get(`${API}/${encodeURIComponent(code)}`, undefined, ownErrorHandling());
  }

  options(): Observable<TransactionTypeOptions> {
    return this.httpService.get(`${API}/options`, undefined, ownErrorHandling());
  }

  /** A new type (PUT) or a change to one (POST with the version read), as the app's other screens do */
  save(type: TransactionType, isNew: boolean): Observable<TransactionType> {
    const body = {
      code: type.code, name: type.name, category: type.category, calcRole: type.calcRole, sign: type.sign,
      description: type.description, active: type.active, version: type.version
    };
    return isNew
      ? this.httpService.put(API, body, ownErrorHandling())
      : this.httpService.post(`${API}/${encodeURIComponent(type.code)}`, body, ownErrorHandling());
  }
}
