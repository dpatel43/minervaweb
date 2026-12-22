import {NgModule} from "@angular/core";
import {RouterModule, Routes} from "@angular/router";
import {HomeComponent} from "./home.component";

let routes: Routes = [
  {
    // tabHost: screens rendered in this component's outlet are kept alive per tab
    path: '', component: HomeComponent, data: {tabHost: true},
    children: [
      {path: 'admin', loadChildren: () => import('./admin/admin.module').then(m => m.AdminModule)},
      {
        path: 'accountmgmt',
        loadChildren: () => import('./accountmgmt/account-mgmt.module').then(m => m.AccountmgmtModule)
      },
      {
        path: 'securitymgmt',
        loadChildren: () => import('./securitymgmt/securitymgmt.module').then(m => m.SecuritymgmtModule)
      },
      {path: 'pma', loadChildren: () => import('./pma/pma.module').then(m => m.PmaModule)},
      {path: 'ibor', loadChildren: () => import('./ibor/ibor.module').then(m => m.IborModule)},
      {path: 'gips', loadChildren: () => import('./gips/gips.module').then(m => m.GipsModule)},
      {path: 'ops', loadChildren: () => import('./ops/ops.module').then(m => m.OpsModule)},
      {path: 'reports', loadChildren: () => import('./reports/reports.module').then(m => m.ReportsModule)},
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class HomeRoutingModule { }
