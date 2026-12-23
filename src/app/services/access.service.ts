/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {map} from 'rxjs/operators';
import {HttpService} from './http.service';
import {ownErrorHandling} from './api-error';

/** The action aliases of the backend's ACL groups that the UI shows or hides buttons for */
export const Actions = {
  CREATE_STAFF_USER: 'CREATE_STAFF_USER',
  EDIT_STAFF_USER: 'EDIT_STAFF_USER',
  RESET_STAFF_PASSWORD: 'RESET_STAFF_PASSWORD',
  VIEW_ACL_GROUP: 'VIEW_ACL_GROUP',
  EDIT_ACL_GROUP: 'EDIT_ACL_GROUP',
  EDIT_TRANSACTION_TYPES: 'EDIT_TRANSACTION_TYPES',
  EDIT_CLASSIFICATIONS: 'EDIT_CLASSIFICATIONS',
  EDIT_SHARED_REPORTS: 'EDIT_SHARED_REPORTS',
  MANAGE_REPORT_SCHEDULES: 'MANAGE_REPORT_SCHEDULES'
} as const;

/**
 * What the signed-in user's ACL group allows (GET /api/user/permittedActions), read once per page load. It only hides
 * buttons: the server checks every call, and answers 403 with a message for anything not allowed. Until the list is in,
 * or when it can't be read (e.g. an older backend), everything shows and the server decides.
 */
@Injectable({
  providedIn: 'root'
})
export class AccessService {
  /** null = not known */
  private readonly actions$ = new BehaviorSubject<Set<string> | null>(null);
  private loading = false;

  constructor(private httpService: HttpService) {
  }

  /** Reads the list once; later calls do nothing */
  load(): void {
    if (this.loading) {
      return;
    }
    this.loading = true;
    this.httpService.get('/api/user/permittedActions', undefined, ownErrorHandling()).subscribe({
      next: (aliases: string[]) => this.actions$.next(new Set(aliases ?? [])),
      error: () => this.actions$.next(null)
    });
  }

  /** Signed out: the next user's list is read afresh */
  reset(): void {
    this.loading = false;
    this.actions$.next(null);
  }

  can(alias: string): boolean {
    const actions = this.actions$.value;
    return !actions || actions.has(alias);
  }

  can$(alias: string): Observable<boolean> {
    return this.actions$.pipe(map(actions => !actions || actions.has(alias)));
  }
}
