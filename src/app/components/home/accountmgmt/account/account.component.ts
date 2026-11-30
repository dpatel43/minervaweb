/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ViewChild} from '@angular/core';
import {AccountListComponent} from '../account-list/account-list.component';

/**
 * Account Management > Account: the account list, and one account's detail in its place. The list stays
 * alive (hidden) while an account is open, so its search, page and sort are kept for the way back.
 */
@Component({
  selector: 'app-account',
  templateUrl: './account.component.html',
  styleUrls: ['./account.component.css'],
  standalone: false
})
export class AccountComponent {
  @ViewChild(AccountListComponent) private list?: AccountListComponent;

  /** The open account's id, 0 for a new one, or null while the list shows */
  editId: number | null = null;

  get detailMode(): boolean {
    return this.editId !== null;
  }

  open(accountId: number): void {
    this.editId = accountId;
  }

  createNew(): void {
    this.editId = 0;
  }

  /** Back from the detail; a save may have added or changed a row */
  onClosed(changed: boolean): void {
    this.editId = null;
    if (changed) {
      this.list?.load();
    }
  }
}
