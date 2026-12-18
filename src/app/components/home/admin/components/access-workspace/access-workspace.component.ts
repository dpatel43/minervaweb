/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component} from '@angular/core';
import {AccessService, Actions} from '../../../../../services/access.service';
import {SectionLink} from '../../../../common/section-rail/section-rail.component';

export type AccessSection = 'staff' | 'groups';

export const ACCESS_SECTIONS: SectionLink<AccessSection>[] = [
  {section: 'staff', name: 'Staff Users', icon: 'bi-people', title: 'Who can sign in, and their ACL group'},
  {section: 'groups', name: 'ACL Groups', icon: 'bi-shield-lock', title: 'What each group may open and do'}
];

export const RAIL_COLLAPSED_KEY = 'accessWorkspace.railCollapsed';

/**
 * Admin > Users & Access: staff users and ACL groups on one screen with a rail of sections. Each section is created on
 * its first visit and kept while the other shows, so it keeps its filters and the user or group it has open.
 */
@Component({
  selector: 'app-access-workspace',
  templateUrl: './access-workspace.component.html',
  styleUrls: ['./access-workspace.component.css'],
  standalone: false
})
export class AccessWorkspaceComponent {
  /** ACL Groups only for a user who may see them */
  get sections(): SectionLink<AccessSection>[] {
    return ACCESS_SECTIONS.filter(s => s.section !== 'groups' || this.access.can(Actions.VIEW_ACL_GROUP));
  }

  readonly railCollapsedKey = RAIL_COLLAPSED_KEY;
  section: AccessSection = 'staff';
  readonly opened = new Set<AccessSection>(['staff']);

  constructor(private access: AccessService) {
  }

  show(section: AccessSection): void {
    this.opened.add(section);
    this.section = section;
  }
}
