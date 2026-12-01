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
  ClassificationOption, PROFILE_SEARCH_KEYS, ProfileDetail, ProfileFieldOption, ProfilePageRequest, ProfileRow, ProfileSearch
} from '../data/profile';

@Injectable({
  providedIn: 'root'
})
export class ProfileService {

  constructor(private httpService: HttpService) {
  }

  findProfiles(search: ProfileSearch, request: ProfilePageRequest): Observable<Page<ProfileRow>> {
    return this.httpService.get('/api/profiles', ProfileService.params(search, request));
  }

  findProfile(profileId: number): Observable<ProfileDetail> {
    return this.httpService.get(`/api/profiles/${profileId}`);
  }

  /** Creates a new profile (id 0) with PUT, or saves an existing one with POST, as the app's other screens do */
  saveProfile(profile: ProfileDetail): Observable<ProfileDetail> {
    return profile.profileId
      ? this.httpService.post(`/api/profiles/${profile.profileId}`, profile)
      : this.httpService.put('/api/profiles', profile);
  }

  findClassifications(): Observable<ClassificationOption[]> {
    return this.httpService.get('/api/profiles/classifications');
  }

  findFields(): Observable<ProfileFieldOption[]> {
    return this.httpService.get('/api/profiles/fields');
  }

  /** The search fields that are set as query parameters, plus Spring's page, size and sort=field,direction */
  static params(search: ProfileSearch, request?: ProfilePageRequest): HttpParams {
    let params = new HttpParams();
    for (const key of PROFILE_SEARCH_KEYS) {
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
