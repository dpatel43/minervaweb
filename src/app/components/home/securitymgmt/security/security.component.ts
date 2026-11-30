/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ViewChild} from '@angular/core';
import {SecurityListComponent} from '../security-list/security-list.component';

/**
 * Security Management > Security: the security list, and one security's detail in its place. The list stays
 * alive (hidden) while a security is open, so its search, page and sort are kept for the way back.
 */
@Component({
  selector: 'app-security',
  templateUrl: './security.component.html',
  styleUrls: ['./security.component.css'],
  standalone: false
})
export class SecurityComponent {
  @ViewChild(SecurityListComponent) private list?: SecurityListComponent;

  /** The open security's id, 0 for a new one, or null while the list shows */
  editId: number | null = null;

  get detailMode(): boolean {
    return this.editId !== null;
  }

  open(securityId: number): void {
    this.editId = securityId;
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
