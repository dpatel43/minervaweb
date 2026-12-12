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
import {DataQualityRule, RULE_SEARCH_KEYS, RulePageRequest, RuleSearch, RuleValue} from '../data/data-quality';

@Injectable({
  providedIn: 'root'
})
export class DataQualityRuleService {

  constructor(private httpService: HttpService) {
  }

  findRules(search: RuleSearch, request: RulePageRequest): Observable<Page<DataQualityRule>> {
    return this.httpService.get('/api/dq/rules', DataQualityRuleService.params(search, request));
  }

  findRule(ruleId: number): Observable<DataQualityRule> {
    return this.httpService.get(`/api/dq/rules/${ruleId}`);
  }

  /** Creates a new rule (no id) with PUT, or saves an existing one with POST, as the app's other screens do */
  saveRule(rule: DataQualityRule): Observable<DataQualityRule> {
    if (rule.ruleId) {
      return this.httpService.post(`/api/dq/rules/${rule.ruleId}`, rule);
    }
    return this.httpService.put('/api/dq/rules', rule);
  }

  /** The values a condition can compare */
  findValues(): Observable<RuleValue[]> {
    return this.httpService.get('/api/dq/rule-values');
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: RuleSearch, request?: RulePageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of RULE_SEARCH_KEYS) {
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
