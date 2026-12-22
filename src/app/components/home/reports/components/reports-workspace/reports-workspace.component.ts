/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnInit, QueryList, ViewChildren} from '@angular/core';
import {SectionLink} from '../../../../common/section-rail/section-rail.component';
import {AccessService} from '../../../../../services/access.service';
import {ReportScope} from '../../../pma/data/report-views/report-view';
import {ReportListComponent} from '../report-list/report-list.component';

export const EDIT_SHARED_REPORTS = 'EDIT_SHARED_REPORTS';

const SECTIONS: SectionLink<ReportScope>[] = [
  {section: 'mine', name: 'My reports', icon: 'bi-person', title: 'The reports you saved'},
  {section: 'shared', name: 'Shared with me', icon: 'bi-people', title: "Others' reports shared with everyone or your ACL group"},
  {section: 'allShared', name: 'All shared', icon: 'bi-shield-check',
    title: 'Every report shared with everyone or any group: yours to change or delete'}
];

export const RAIL_COLLAPSED_KEY = 'reportsWorkspace.railCollapsed';

/**
 * Reports > Reports: the saved reports of every type in a rail of sections (My reports, Shared with me, and for users
 * who may edit shared reports All shared), each a list created on its first visit and kept while another shows. New and
 * Edit open the builder in place of the lists; Back returns to them, reloaded.
 */
@Component({
  selector: 'app-reports-workspace',
  templateUrl: './reports-workspace.component.html',
  styleUrls: ['./reports-workspace.component.css'],
  standalone: false
})
export class ReportsWorkspaceComponent implements OnInit {
  @ViewChildren(ReportListComponent) private lists!: QueryList<ReportListComponent>;

  readonly railCollapsedKey = RAIL_COLLAPSED_KEY;
  sections: SectionLink<ReportScope>[] = SECTIONS.filter(s => s.section !== 'allShared');
  section: ReportScope = 'mine';
  readonly opened = new Set<ReportScope>(['mine']);
  /** The builder: undefined = the lists show, null = a new report, a number = that report */
  building: number | null | undefined = undefined;

  constructor(private access: AccessService) {
  }

  ngOnInit(): void {
    this.access.can$(EDIT_SHARED_REPORTS).subscribe(can => this.sections = can ? SECTIONS : SECTIONS.filter(s => s.section !== 'allShared'));
  }

  show(section: ReportScope): void {
    this.opened.add(section);
    this.section = section;
  }

  openBuilder(reportId: number | null): void {
    this.building = reportId;
  }

  closeBuilder(changed: boolean): void {
    this.building = undefined;
    if (changed) {
      // A new report is the user's own: show it
      this.lists?.forEach(list => list.reload());
    }
  }
}
