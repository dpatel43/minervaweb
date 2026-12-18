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
import {AclGroup} from '../../data/acl-group';
import {AclGroupService} from '../../services/acl-group.service';
import {AccessService, Actions} from '../../../../../services/access.service';
import {SEARCH_DEBOUNCE_MS} from '../staff-users/staff-users.component';

/** The ACL groups by name, with how many staff users each has; a group, or New group, opens the editor in place */
@Component({
  selector: 'app-acl-groups',
  templateUrl: './acl-groups.component.html',
  styleUrls: ['../staff-users/staff-users.component.css'],
  standalone: false
})
export class AclGroupsComponent implements OnInit, OnDestroy {
  readonly pageSizeOptions = [20, 50, 100];

  groups: AclGroup[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 50;
  name = '';
  loading = false;
  loaded = false;
  error: string | null = null;
  /** The group whose editor shows instead of the list: 0 is a new one */
  openGroupId: number | null = null;

  private readonly typed = new Subject<void>();
  private typing?: Subscription;
  private load?: Subscription;

  constructor(private aclGroupService: AclGroupService, private access: AccessService) {
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_ACL_GROUP);
  }

  ngOnInit(): void {
    this.typing = this.typed.pipe(debounceTime(SEARCH_DEBOUNCE_MS)).subscribe(() => this.search());
    this.refresh();
  }

  ngOnDestroy(): void {
    this.typing?.unsubscribe();
    this.load?.unsubscribe();
  }

  onType(): void {
    this.typed.next();
  }

  search(): void {
    this.pageIndex = 0;
    this.refresh();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.refresh();
  }

  open(aclGroupId: number): void {
    this.openGroupId = aclGroupId;
  }

  /** Back from the editor, or the group deleted: the list as it is now */
  close(): void {
    this.openGroupId = null;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = this.aclGroupService.groups(this.name, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.groups = page.content ?? [];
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

  trackGroup(index: number, group: AclGroup): number {
    return group.aclGroupId;
  }
}
