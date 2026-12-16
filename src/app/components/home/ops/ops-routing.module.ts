/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {OpsComponent} from './ops.component';
import {WorkflowWorkspaceComponent} from './components/workflow-workspace/workflow-workspace.component';

const routes: Routes = [
  {
    path: '', component: OpsComponent,
    children: [
      {path: 'workflow', component: WorkflowWorkspaceComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class OpsRoutingModule {
}
