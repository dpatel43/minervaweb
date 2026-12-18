import {NgModule} from '@angular/core';
import {AdminComponent} from './admin.component';
import {MineraCommonModule} from "../../common/minera-common.module";
import {AdminRoutingModule} from "./admin-routing.module";
import {HomeModule} from "../home.module";
import {AccessWorkspaceComponent} from './components/access-workspace/access-workspace.component';
import {StaffUsersComponent} from './components/staff-users/staff-users.component';
import {StaffUserEditorComponent} from './components/staff-user-editor/staff-user-editor.component';
import {AclGroupsComponent} from './components/acl-groups/acl-groups.component';
import {AclGroupEditorComponent} from './components/acl-group-editor/acl-group-editor.component';

@NgModule({
  declarations: [AdminComponent, AccessWorkspaceComponent, StaffUsersComponent, StaffUserEditorComponent, AclGroupsComponent,
    AclGroupEditorComponent],
  imports: [
    MineraCommonModule,
    AdminRoutingModule,
    HomeModule
  ]
})
export class AdminModule {
}
