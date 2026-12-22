/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {ReportsComponent} from './reports.component';
import {ReportsWorkspaceComponent} from './components/reports-workspace/reports-workspace.component';
import {ReportBrandingComponent} from './components/report-branding/report-branding.component';

const routes: Routes = [
  {
    path: '', component: ReportsComponent,
    children: [
      {path: 'library', component: ReportsWorkspaceComponent},
      {path: 'branding', component: ReportBrandingComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ReportsRoutingModule {
}
