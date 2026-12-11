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
import {
  Coupon, SECURITY_SEARCH_KEYS, SectorOption, SecurityDetail, SecurityPageRequest, SecurityRow, SecuritySearch, SecurityTypeOption
} from '../data/security';

@Injectable({
  providedIn: 'root'
})
export class SecurityService {

  constructor(private httpService: HttpService) {
  }

  findSecurities(search: SecuritySearch, request: SecurityPageRequest): Observable<Page<SecurityRow>> {
    return this.httpService.get('/api/securities', SecurityService.params(search, request));
  }

  findSecurity(securityId: number): Observable<SecurityDetail> {
    return this.httpService.get(`/api/securities/${securityId}`);
  }

  /** Creates a new security (id 0) with PUT, or saves an existing one with POST, as the app's other screens do */
  saveSecurity(security: SecurityDetail): Observable<SecurityDetail> {
    return security.securityId
      ? this.httpService.post(`/api/securities/${security.securityId}`, security)
      : this.httpService.put('/api/securities', security);
  }

  /** A bond's coupons, worked out by the API from its saved terms */
  findCoupons(securityId: number): Observable<Coupon[]> {
    return this.httpService.get(`/api/securities/${securityId}/coupons`);
  }

  findSecurityTypes(): Observable<SecurityTypeOption[]> {
    return this.httpService.get('/api/securities/types');
  }

  findSectors(): Observable<SectorOption[]> {
    return this.httpService.get('/api/securities/sectors');
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: SecuritySearch, request?: SecurityPageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of SECURITY_SEARCH_KEYS) {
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
