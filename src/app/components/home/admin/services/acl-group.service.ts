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
import {Page} from '../../../../models/page';
import {AclGroup, ActionModuleGroup} from '../data/acl-group';

const API = '/api/aclgroup';

/** ACL groups; every call shows its own error */
@Injectable({
  providedIn: 'root'
})
export class AclGroupService {

  constructor(private httpService: HttpService) {
  }

  /** A page of groups by name, active and inactive, with their member counts */
  groups(name: string, page: number, size: number): Observable<Page<AclGroup>> {
    let params = new HttpParams().set('page', page).set('size', size).set('sort', 'name,asc');
    if (name.trim()) {
      params = params.set('name', name.trim());
    }
    return this.httpService.get(API, params, ownErrorHandling());
  }

  group(aclGroupId: number): Observable<AclGroup> {
    return this.httpService.get(`${API}/${aclGroupId}`, undefined, ownErrorHandling());
  }

  /** Every staff action, by menu */
  actions(): Observable<ActionModuleGroup[]> {
    return this.httpService.get(`${API}/actions`, undefined, ownErrorHandling());
  }

  /** Creates (aclGroupId 0) or changes a group; the server adds each action's parents */
  save(group: AclGroup): Observable<AclGroup> {
    return this.httpService.post(API, group, ownErrorHandling());
  }

  /** Only a group without staff users (409 otherwise) */
  delete(aclGroupId: number): Observable<void> {
    return this.httpService.delete(`${API}/${aclGroupId}`, ownErrorHandling());
  }
}
