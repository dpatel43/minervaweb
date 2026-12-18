import {NgModule} from "@angular/core";
import {RouterModule, Routes} from "@angular/router";
import {AdminComponent} from "./admin.component";
import {AccessWorkspaceComponent} from "./components/access-workspace/access-workspace.component";

const routes: Routes = [
  {
    path: '', component: AdminComponent,
    children: [
      {path: 'access', component: AccessWorkspaceComponent},
      // the old Staff User screen, now a section of Users & Access (bookmarks and saved tabs)
      {path: 'staff-user', redirectTo: 'access', pathMatch: 'full'}
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule {
}
