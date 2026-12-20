/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {ownErrorHandling} from '../../../../services/api-error';
import {FieldDetail, FieldItem} from '../data/field-catalog';

/** The calculation fields as configured, read only */
@Injectable({providedIn: 'root'})
export class FieldCatalogService {

  constructor(private http: HttpService) {
  }

  findFields(): Observable<FieldItem[]> {
    return this.http.get('/api/pma/fields', undefined, ownErrorHandling());
  }

  findField(fieldId: number): Observable<FieldDetail> {
    return this.http.get(`/api/pma/fields/${fieldId}`, undefined, ownErrorHandling());
  }
}
