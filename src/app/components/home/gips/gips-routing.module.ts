/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {GipsComponent} from './gips.component';
import {GipsWorkspaceComponent} from './components/gips-workspace/gips-workspace.component';

const routes: Routes = [
  {
    path: '', component: GipsComponent,
    children: [
      {path: 'composites', component: GipsWorkspaceComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class GipsRoutingModule {
}
