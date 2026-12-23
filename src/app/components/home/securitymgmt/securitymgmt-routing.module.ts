/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {RouterModule, Routes} from '@angular/router';
import {SecuritymgmtComponent} from './securitymgmt.component';
import {SecurityComponent} from './security/security.component';
import {ClassificationsComponent} from './classifications/classifications.component';

const routes: Routes = [
  {
    path: '', component: SecuritymgmtComponent,
    children: [
      {path: 'security', component: SecurityComponent},
      {path: 'classifications', component: ClassificationsComponent}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class SecuritymgmtRoutingModule {
}
