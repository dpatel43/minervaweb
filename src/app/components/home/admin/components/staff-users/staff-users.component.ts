/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {Subject, Subscription} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {CacheService} from '../../../../../services/cache.service';
import {CacheResult} from '../../../../../models/cache-result';
import {SearchStaffUser, StaffUserFilter} from '../../data/search-staff-user';
import {StaffUserService} from '../../services/staff-user.service';
import {AccessService, Actions} from '../../../../../services/access.service';

export const ACL_GROUP_CACHE_NAME = 'aclGroupCache';
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * The staff users, by first name: search the names, pick an ACL group or active / inactive. A user, or New user,
 * opens the editor in place; back from it, the list shows as it is now.
 */
@Component({
  selector: 'app-staff-users',
  templateUrl: './staff-users.component.html',
  styleUrls: ['./staff-users.component.css'],
  standalone: false
})
export class StaffUsersComponent implements OnInit, OnDestroy {
  readonly pageSizeOptions = [20, 50, 100];

  users: SearchStaffUser[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 50;
  filter: StaffUserFilter = {text: '', aclGroupId: null, active: null};
  /** The groups for the filter: the active ones (the picker's list) */
  groups: CacheResult<number>[] = [];
  loading = false;
  loaded = false;
  error: string | null = null;
  /** The user whose editor shows instead of the list: 0 is a new one */
  openUserId: number | null = null;

  private readonly typed = new Subject<void>();
  private typing?: Subscription;
  private load?: Subscription;

  constructor(private staffUserService: StaffUserService, private cacheService: CacheService, private access: AccessService) {
  }

  get canCreate(): boolean {
    return this.access.can(Actions.CREATE_STAFF_USER);
  }

  ngOnInit(): void {
    this.typing = this.typed.pipe(debounceTime(SEARCH_DEBOUNCE_MS)).subscribe(() => this.applyFilters());
    this.cacheService.findResults(ACL_GROUP_CACHE_NAME, '').subscribe({
      next: (groups: CacheResult<number>[]) => this.groups = [...(groups ?? [])].sort((a, b) => a.displayValue.localeCompare(b.displayValue)),
      error: () => this.groups = []
    });
    this.refresh();
  }

  ngOnDestroy(): void {
    this.typing?.unsubscribe();
    this.load?.unsubscribe();
  }

  get filtered(): boolean {
    return !!this.filter.text.trim() || this.filter.aclGroupId !== null || this.filter.active !== null;
  }

  onType(): void {
    this.typed.next();
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.refresh();
  }

  clearFilters(): void {
    this.filter = {text: '', aclGroupId: null, active: null};
    this.applyFilters();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.refresh();
  }

  open(staffUserId: number): void {
    this.openUserId = staffUserId;
  }

  /** Back from the editor: the list as it is now */
  close(): void {
    this.openUserId = null;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = this.staffUserService.findStaffUsers(this.filter, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.users = page.content ?? [];
          this.total = page.totalElements ?? 0;
          this.loaded = true;
          this.error = null;
        },
        error: error => {
          this.loaded = true;
          this.error = apiErrorMessage(error);
        }
      });
  }

  fullName(user: SearchStaffUser): string {
    return [user.firstName, user.middleName, user.lastName].filter(name => !!name).join(' ');
  }

  trackUser(index: number, user: SearchStaffUser): number {
    return user.staffUserId;
  }
}
