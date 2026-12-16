/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {HttpParams} from '@angular/common/http';
import {Blend, BlendRebalance, BlendUse} from '../data/blend';
import {Page} from '../../../../models/page';

/** A blended benchmark's definition: its rebalance frequency and dated versions */
@Injectable({providedIn: 'root'})
export class BlendService {

  constructor(private httpService: HttpService) {
  }

  findBlend(accountId: number): Observable<Blend> {
    return this.httpService.get(`/api/blends/${accountId}`);
  }

  /** A page of the blend versions an Index is in, by blend code, latest version first */
  findUses(indexAccountId: number, page: number, size: number): Observable<Page<BlendUse>> {
    return this.httpService.get(`/api/blends/used-by/${indexAccountId}`,
      new HttpParams().append('page', String(page)).append('size', String(size)));
  }

  /** A page of the blend's rebalances, newest first */
  findRebalances(accountId: number, page: number, size: number): Observable<Page<BlendRebalance>> {
    return this.httpService.get(`/api/blends/${accountId}/rebalances`,
      new HttpParams().append('page', String(page)).append('size', String(size)));
  }

  /** Saves the whole definition; refused when it breaks a rule, changes what is locked, or someone else saved since */
  saveBlend(accountId: number, blend: Blend): Observable<Blend> {
    return this.httpService.post(`/api/blends/${accountId}`, blend);
  }
}
