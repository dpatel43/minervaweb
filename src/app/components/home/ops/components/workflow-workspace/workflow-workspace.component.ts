/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ChangeDetectorRef, Component, ViewChild} from '@angular/core';
import {SectionLink} from '../../../../common/section-rail/section-rail.component';
import {WorkflowRun} from '../../data/workflow';
import {WorkflowRunsComponent} from '../workflow-runs/workflow-runs.component';

export type WorkflowSection = 'runs' | 'files' | 'settings';

export const WORKFLOW_SECTIONS: SectionLink<WorkflowSection>[] = [
  {section: 'runs', name: 'Runs', icon: 'bi-diagram-3', title: 'The batches and how their runs went'},
  {section: 'files', name: 'Files', icon: 'bi-file-earmark-arrow-down', title: 'Every file received; upload a batch by hand'},
  {section: 'settings', name: 'Settings', icon: 'bi-gear', title: 'FTP polling, rules and the file layouts'}
];

export const RAIL_COLLAPSED_KEY = 'workflowWorkspace.railCollapsed';

/**
 * Ops > Inbound Workflow: one workspace with a rail of sections. Each section is created on its first visit and kept
 * while another shows, so Runs keeps its filters and the run it has open.
 */
@Component({
  selector: 'app-workflow-workspace',
  templateUrl: './workflow-workspace.component.html',
  styleUrls: ['./workflow-workspace.component.css'],
  standalone: false
})
export class WorkflowWorkspaceComponent {
  @ViewChild(WorkflowRunsComponent) private runs?: WorkflowRunsComponent;

  readonly sections = WORKFLOW_SECTIONS;
  readonly railCollapsedKey = RAIL_COLLAPSED_KEY;
  section: WorkflowSection = 'runs';
  readonly opened = new Set<WorkflowSection>(['runs']);

  constructor(private changes: ChangeDetectorRef) {
  }

  show(section: WorkflowSection): void {
    this.opened.add(section);
    this.section = section;
  }

  /** A batch was uploaded or polled, or a file's run link clicked: show that run */
  openRun(run: WorkflowRun | number): void {
    this.show('runs');
    this.changes.detectChanges();
    this.runs?.open(typeof run === 'number' ? run : run.runId);
  }
}
