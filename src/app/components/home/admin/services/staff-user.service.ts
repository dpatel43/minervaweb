import {Injectable} from '@angular/core';
import {HttpParams} from "@angular/common/http";
import {Observable} from "rxjs";
import {HttpService} from "../../../../services/http.service";
import {ownErrorHandling} from "../../../../services/api-error";
import {StaffUser} from "../data/staff-user";
import {SearchStaffUser, StaffUserFilter} from "../data/search-staff-user";
import {Page} from "../../../../models/page";

@Injectable({
  providedIn: 'root'
})
export class StaffUserService {

  constructor(private httpService: HttpService) {
  }

  /** Creates (staffUserId 0) or changes a staff user; the caller shows the error */
  postStaffUser(staffUser: StaffUser): Observable<StaffUser> {
    return this.httpService.post('/api/staffuser', staffUser, ownErrorHandling());
  }

  /** A page of staff users, by first name */
  findStaffUsers(filter: StaffUserFilter, page: number, size: number): Observable<Page<SearchStaffUser>> {
    let params = new HttpParams().set('page', page).set('size', size).set('sort', 'firstName,asc');
    if (filter.text.trim()) {
      params = params.set('text', filter.text.trim());
    }
    if (filter.aclGroupId !== null) {
      params = params.set('aclGroupId', filter.aclGroupId);
    }
    if (filter.active !== null) {
      params = params.set('active', filter.active);
    }
    return this.httpService.get('/api/staffuser', params, ownErrorHandling());
  }

  findStaffUserById(staffUserId: number): Observable<StaffUser> {
    return this.httpService.get('/api/findStaffUserById', new HttpParams().set('staffUserId', staffUserId), ownErrorHandling());
  }

  /** An admin sets a new password for a staff user */
  resetPassword(staffUserId: number, password: string): Observable<void> {
    return this.httpService.post(`/api/staffuser/${staffUserId}/password`, {password}, ownErrorHandling());
  }
}
