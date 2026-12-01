/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ViewChild} from '@angular/core';
import {ProfileListComponent} from './profile-list/profile-list.component';

/** PMA > Setup > Profile: the profile list, and one profile's detail in its place */
@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.css'],
  standalone: false
})
export class ProfileComponent {
  @ViewChild(ProfileListComponent) private list?: ProfileListComponent;

  /** The open profile's id, 0 for a new one, or null while the list shows */
  editId: number | null = null;

  get detailMode(): boolean {
    return this.editId !== null;
  }

  open(profileId: number): void {
    this.editId = profileId;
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
