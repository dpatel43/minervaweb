/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ChangeDetectorRef, Component, OnInit, ViewChild} from '@angular/core';
import {SectionLink} from '../../../../common/section-rail/section-rail.component';
import {ALL_WORKFLOWS, WorkflowRun, WorkflowType} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';
import {WorkflowRunsComponent} from '../workflow-runs/workflow-runs.component';

export type WorkflowSection = 'runs' | 'files' | 'settings';

export const WORKFLOW_SECTIONS: SectionLink<WorkflowSection>[] = [
  {section: 'runs', name: 'Runs', icon: 'bi-diagram-3', title: 'The batches and how their runs went'},
  {section: 'files', name: 'Files', icon: 'bi-file-earmark-arrow-down', title: 'Every file received; upload a batch by hand'},
  {section: 'settings', name: 'Settings', icon: 'bi-gear', title: 'FTP polling, rules and the file layouts'}
];

export const RAIL_COLLAPSED_KEY = 'workflowWorkspace.railCollapsed';

/** The workflow type last picked, kept in the browser (tabs are keyed by their address, so it is not in it) */
export const WORKFLOW_TYPE_KEY = 'workflowWorkspace.type';

/**
 * Ops > Inbound Workflow: one workspace with a rail of sections. Each section is created on its first visit and kept
 * while another shows, so Runs keeps its filters and the run it has open. With more than one workflow type (PMA, IBOR...) a
 * picker over the sections chooses whose runs, files and settings they show, or All; with one, there is no picker.
 */
@Component({
  selector: 'app-workflow-workspace',
  templateUrl: './workflow-workspace.component.html',
  styleUrls: ['./workflow-workspace.component.css'],
  standalone: false
})
export class WorkflowWorkspaceComponent implements OnInit {
  @ViewChild(WorkflowRunsComponent) private runs?: WorkflowRunsComponent;

  readonly sections = WORKFLOW_SECTIONS;
  readonly railCollapsedKey = RAIL_COLLAPSED_KEY;
  section: WorkflowSection = 'runs';
  readonly opened = new Set<WorkflowSection>(['runs']);
  readonly allWorkflows = ALL_WORKFLOWS;

  /** Null until loaded; the sections wait for them, so they never show the wrong type's data */
  types: WorkflowType[] | null = null;
  /** A type's code or ALL; null when the types could not be read: the API's defaults then (every type's runs, PMA's settings) */
  workflowType: string | null = null;

  constructor(private changes: ChangeDetectorRef, private workflowService: WorkflowService) {
  }

  ngOnInit(): void {
    this.workflowService.types().subscribe({
      next: types => this.useTypes(types ?? []),
      error: () => this.useTypes([])
    });
  }

  get showPicker(): boolean {
    return (this.types?.length ?? 0) > 1;
  }

  pick(type: string): void {
    this.workflowType = type;
    try {
      localStorage.setItem(WORKFLOW_TYPE_KEY, type);
    } catch {
      // storage off: the choice lasts while the page is open
    }
  }

  show(section: WorkflowSection): void {
    this.opened.add(section);
    this.section = section;
  }

  private useTypes(types: WorkflowType[]): void {
    this.types = types;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(WORKFLOW_TYPE_KEY);
    } catch {
      stored = null;
    }
    const known = (code: string | null) => !!code && (types.some(t => t.code === code) || (code === ALL_WORKFLOWS && types.length > 1));
    this.workflowType = known(stored) ? stored : (types.find(t => t.defaultType) ?? types[0])?.code ?? null;
  }

  /** A batch was uploaded or polled, or a file's run link clicked: show that run */
  openRun(run: WorkflowRun | number): void {
    this.show('runs');
    this.changes.detectChanges();
    this.runs?.open(typeof run === 'number' ? run : run.runId);
  }
}
