/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {IborComponent} from './ibor.component';
import {IborWorkspaceComponent} from './components/ibor-workspace/ibor-workspace.component';

const routes: Routes = [
  {
    path: '', component: IborComponent,
    children: [
      {path: 'workspace', component: IborWorkspaceComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class IborRoutingModule {
}
