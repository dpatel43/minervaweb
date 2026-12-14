/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {CompositeSettings, ModelFee} from '../data/composite';

/** A composite's GIPS settings and model fees */
@Injectable({
  providedIn: 'root'
})
export class CompositeService {

  constructor(private httpService: HttpService) {
  }

  /** The settings; all empty, with no version, when they were never saved */
  findSettings(accountId: number): Observable<CompositeSettings> {
    return this.httpService.get(`/api/gips/composites/${accountId}`);
  }

  /** Creates them the first time (version null), then updates them */
  saveSettings(accountId: number, settings: CompositeSettings): Observable<CompositeSettings> {
    return this.httpService.post(`/api/gips/composites/${accountId}`, settings);
  }

  /** Latest first */
  findModelFees(accountId: number): Observable<ModelFee[]> {
    return this.httpService.get(`/api/accounts/${accountId}/model-fees`);
  }

  addModelFee(accountId: number, fee: ModelFee): Observable<ModelFee> {
    return this.httpService.put(`/api/accounts/${accountId}/model-fees`, fee);
  }

  /** Changes its rate; a fee keeps its start month */
  updateModelFee(accountId: number, fee: ModelFee): Observable<ModelFee> {
    return this.httpService.post(`/api/accounts/${accountId}/model-fees/${fee.modelFeeId}`, fee);
  }

  removeModelFee(accountId: number, fee: ModelFee, reason: string | null): Observable<void> {
    return this.httpService.post(`/api/accounts/${accountId}/model-fees/${fee.modelFeeId}/remove`, {version: fee.version, reason});
  }
}
