/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnInit, QueryList, ViewChild, ViewChildren} from '@angular/core';
import {SectionLink} from '../../../../common/section-rail/section-rail.component';
import {Actions, AccessService} from '../../../../../services/access.service';
import {ReportScope} from '../../../pma/data/report-views/report-view';
import {ReportListComponent} from '../report-list/report-list.component';
import {ReportDocumentsComponent} from '../report-documents/report-documents.component';
import {ReportTemplatesComponent} from '../report-templates/report-templates.component';
import {ReportSchedulesComponent} from '../report-schedules/report-schedules.component';

export const EDIT_SHARED_REPORTS = Actions.EDIT_SHARED_REPORTS;

/** The lists of reports, the document templates, and the documents made from them */
export type WorkspaceSection = ReportScope | 'templates' | 'schedules' | 'documents';

const SECTIONS: SectionLink<WorkspaceSection>[] = [
  {section: 'mine', name: 'My reports', icon: 'bi-person', title: 'The reports you saved'},
  {section: 'shared', name: 'Shared with me', icon: 'bi-people', title: "Others' reports shared with everyone or your ACL group"},
  {section: 'allShared', name: 'All shared', icon: 'bi-shield-check',
    title: 'Every report shared with everyone or any group: yours to change or delete'},
  {section: 'templates', name: 'Templates', icon: 'bi-journals',
    title: 'Packs of a cover, key figures, charts, report tables and text, made into one PDF'},
  {section: 'schedules', name: 'Schedules', icon: 'bi-calendar-check',
    title: "Reports and templates made at set times for accounts, profiles or composites and put on the SFTP server"},
  {section: 'documents', name: 'Documents', icon: 'bi-file-earmark-text', title: 'The PDF and Excel files made from reports'}
];

export const RAIL_COLLAPSED_KEY = 'reportsWorkspace.railCollapsed';

/**
 * Reports > Reports: the saved reports of every type in a rail of sections (My reports, Shared with me, and for users
 * who may edit shared reports All shared), each a list created on its first visit and kept while another shows, then
 * Templates, Schedules (files made at set times and put on the SFTP server) and Documents, the PDF and Excel files made. New and Edit open the builder in place of the lists; Back returns
 * to them, reloaded.
 */
@Component({
  selector: 'app-reports-workspace',
  templateUrl: './reports-workspace.component.html',
  styleUrls: ['./reports-workspace.component.css'],
  standalone: false
})
export class ReportsWorkspaceComponent implements OnInit {
  @ViewChildren(ReportListComponent) private lists!: QueryList<ReportListComponent>;
  @ViewChild(ReportTemplatesComponent) private templateList?: ReportTemplatesComponent;
  @ViewChild(ReportDocumentsComponent) private documentList?: ReportDocumentsComponent;
  @ViewChild(ReportSchedulesComponent) private scheduleList?: ReportSchedulesComponent;

  readonly railCollapsedKey = RAIL_COLLAPSED_KEY;
  sections: SectionLink<WorkspaceSection>[] = SECTIONS.filter(s => s.section !== 'allShared');
  section: WorkspaceSection = 'mine';
  readonly opened = new Set<WorkspaceSection>(['mine']);
  /** The builder: undefined = the lists show, null = a new report, a number = that report */
  building: number | null | undefined = undefined;
  /** The template editor: undefined = the lists show, null = a new template, a number = that template */
  editingTemplate: number | null | undefined = undefined;
  /** The schedule editor: undefined = the lists show, null = a new schedule, a number = that schedule */
  editingSchedule: number | null | undefined = undefined;

  constructor(private access: AccessService) {
  }

  ngOnInit(): void {
    this.access.can$(EDIT_SHARED_REPORTS).subscribe(can => this.sections = can ? SECTIONS : SECTIONS.filter(s => s.section !== 'allShared'));
  }

  show(section: WorkspaceSection): void {
    this.opened.add(section);
    this.section = section;
  }

  openBuilder(reportId: number | null): void {
    this.building = reportId;
  }

  openTemplate(templateId: number | null): void {
    this.editingTemplate = templateId;
  }

  closeTemplate(changed: boolean): void {
    this.editingTemplate = undefined;
    if (changed) {
      this.templateList?.reload();
    }
    // A pack may have been made in the editor
    this.documentList?.reload();
  }

  /** A pack was made from the list: Documents shows it next time */
  onPackMade(): void {
    this.documentList?.reload();
  }

  openSchedule(scheduleId: number | null): void {
    this.editingSchedule = scheduleId;
  }

  closeSchedule(changed: boolean): void {
    this.editingSchedule = undefined;
    if (changed) {
      this.scheduleList?.reload();
      // a run made documents
      this.documentList?.reload();
    }
  }

  get editing(): boolean {
    return this.building !== undefined || this.editingTemplate !== undefined || this.editingSchedule !== undefined;
  }

  closeBuilder(changed: boolean): void {
    this.building = undefined;
    if (changed) {
      // A new report is the user's own: show it
      this.lists?.forEach(list => list.reload());
    }
  }
}
