/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MineraCommonModule} from '../../common/minera-common.module';
import {OpsRoutingModule} from './ops-routing.module';
import {OpsComponent} from './ops.component';
import {WorkflowWorkspaceComponent} from './components/workflow-workspace/workflow-workspace.component';
import {WorkflowRunsComponent} from './components/workflow-runs/workflow-runs.component';
import {WorkflowRunDetailComponent} from './components/workflow-run-detail/workflow-run-detail.component';
import {WorkflowFilesComponent} from './components/workflow-files/workflow-files.component';
import {WorkflowSettingsComponent} from './components/workflow-settings/workflow-settings.component';

/** Ops: the inbound data workflow (runs, files, settings) */
@NgModule({
  declarations: [OpsComponent, WorkflowWorkspaceComponent, WorkflowRunsComponent, WorkflowRunDetailComponent, WorkflowFilesComponent,
    WorkflowSettingsComponent],
  imports: [
    MineraCommonModule,
    OpsRoutingModule
  ]
})
export class OpsModule {
}
