import { Injectable } from '@angular/core';
import {BaseService} from "../../../../services/base.service";
import {HttpService} from "../../../../services/http.service";
import {ownErrorHandling} from "../../../../services/api-error";
import {Observable} from "rxjs";

@Injectable({
  providedIn: 'root'
})
export class UserService extends BaseService {

  constructor(private httpService: HttpService) { super(); }

  getPermittedModuleGroups() {
    return this.httpService.get('/api/user/getPermittedModuleGroups');
  }

  /** The signed-in user changes their own password; the caller shows the error */
  changePassword(currentPassword: string, password: string): Observable<void> {
    return this.httpService.post('/api/user/password', {currentPassword, password}, ownErrorHandling());
  }
}
