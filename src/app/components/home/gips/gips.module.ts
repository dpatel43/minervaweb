/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MatTabsModule} from '@angular/material/tabs';
import {MineraCommonModule} from '../../common/minera-common.module';
import {HomeModule} from '../home.module';
import {GipsRoutingModule} from './gips-routing.module';
import {GipsComponent} from './gips.component';
import {GipsExceptionsComponent} from './components/gips-exceptions/gips-exceptions.component';
import {GipsFirmComponent} from './components/gips-firm/gips-firm.component';
import {GipsIssuedReportsComponent} from './components/gips-issued-reports/gips-issued-reports.component';
import {GipsJobListComponent} from './components/gips-job-list/gips-job-list.component';
import {GipsJobsComponent} from './components/gips-jobs/gips-jobs.component';
import {GipsMembersComponent} from './components/gips-members/gips-members.component';
import {GipsNotesComponent} from './components/gips-notes/gips-notes.component';
import {GipsReportComponent} from './components/gips-report/gips-report.component';
import {GipsReturnsComponent} from './components/gips-returns/gips-returns.component';
import {GipsWorkspaceComponent} from './components/gips-workspace/gips-workspace.component';

@NgModule({
  declarations: [GipsComponent, GipsWorkspaceComponent, GipsJobsComponent, GipsMembersComponent, GipsExceptionsComponent, GipsReturnsComponent,
    GipsFirmComponent, GipsJobListComponent, GipsNotesComponent, GipsReportComponent,
    GipsIssuedReportsComponent],
  imports: [
    MineraCommonModule,
    // the account autocomplete
    HomeModule,
    MatTabsModule,
    GipsRoutingModule
  ]
})
export class GipsModule {
}
