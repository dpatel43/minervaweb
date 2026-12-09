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
  ClassificationOption, PROFILE_SEARCH_KEYS, ProfileAccount, ProfileAccountsChange, ProfileAccountsChanged, ProfileDetail,
  ProfileFieldOption, ProfilePageRequest, ProfileRow, ProfileSearch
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

  /**
   * Creates a new profile (id 0) with PUT, or saves an existing one with POST, as the app's other screens do. A new
   * profile with copyAccountsFrom gets every account of that profile, copied by the API in the same save.
   */
  saveProfile(profile: ProfileDetail, copyAccountsFrom?: number | null): Observable<ProfileDetail> {
    if (profile.profileId) {
      return this.httpService.post(`/api/profiles/${profile.profileId}`, profile);
    }
    return this.httpService.put(copyAccountsFrom ? `/api/profiles?copyAccountsFrom=${copyAccountsFrom}` : '/api/profiles', profile);
  }

  /** One page of the profile's accounts, by code; text matches part of a code or name */
  findProfileAccounts(profileId: number, text: string, page: number, size: number): Observable<Page<ProfileAccount>> {
    let params = new HttpParams().append('page', String(page)).append('size', String(size));
    if (text.trim()) {
      params = params.append('text', text.trim());
    }
    return this.httpService.get(`/api/profiles/${profileId}/accounts`, params);
  }

  /** Adds and takes off accounts by id; saved at once, apart from the profile's own Save */
  changeProfileAccounts(profileId: number, change: ProfileAccountsChange): Observable<ProfileAccountsChanged> {
    return this.httpService.post(`/api/profiles/${profileId}/accounts`, change);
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
