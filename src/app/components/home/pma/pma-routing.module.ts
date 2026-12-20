/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from "@angular/core";
import {RouterModule, Routes} from "@angular/router";
import {PmaComponent} from "./pma.component";
import {FieldsComponent} from "./components/fields/fields.component";
import {ProcessorComponent} from "./components/processor/processor.component";
import {PMAExportComponent} from "./components/pmaexport/pmaexport.component";
import {PmaHistoryComponent} from "./components/pma-history/pma-history.component";
import {AttributionComponent} from './components/attribution/attribution.component';
import {ProfileComponent} from "./components/profile/profile.component";
import {DashboardComponent} from "./components/dashboard/dashboard.component";
import {DqWorkspaceComponent} from "./components/data-quality/dq-workspace/dq-workspace.component";
import {TransactionTypesComponent} from "./components/transaction-types/transaction-types.component";


let routes: Routes = [
  {
    path: '', component: PmaComponent,
    children: [
      {path: 'field', component: FieldsComponent},
      {path: 'processor', component: ProcessorComponent},
      {path: 'pmaexport', component: PMAExportComponent},
      {path: 'pma-history', component: PmaHistoryComponent},
      {path: 'attribution', component: AttributionComponent},
      {path: 'profile', component: ProfileComponent},
      {path: 'dashboard', component: DashboardComponent},
      {path: 'data-quality', component: DqWorkspaceComponent},
      {path: 'transaction-types', component: TransactionTypesComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PmaRoutingModule {
}
