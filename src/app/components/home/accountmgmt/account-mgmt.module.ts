import { NgModule } from '@angular/core';
import {MineraCommonModule} from "../../common/minera-common.module";
import {AccountMgmtRoutingModule} from "./account-mgmt-routing.module";
import {HomeModule} from "../home.module";
import { AccountComponent } from './account/account.component';
import { AccountListComponent } from './account-list/account-list.component';
import { AccountDetailComponent } from './account-detail/account-detail.component';
import { AccountmgmtComponent } from './accountmgmt.component';
import {AccountMembersComponent} from './account-members/account-members.component';
import {AccountMemberOfComponent} from './account-member-of/account-member-of.component';
import {CompositeSettingsComponent} from './composite-settings/composite-settings.component';
import {BlendVersionsComponent} from './blend-versions/blend-versions.component';
import {UsedInBlendsComponent} from './used-in-blends/used-in-blends.component';
import {BlendRebalancesComponent} from './blend-rebalances/blend-rebalances.component';
import {ModelFeesComponent} from './model-fees/model-fees.component';

@NgModule({
  declarations: [AccountmgmtComponent, AccountComponent, AccountListComponent, AccountDetailComponent, AccountMembersComponent,
    AccountMemberOfComponent, CompositeSettingsComponent, ModelFeesComponent, BlendVersionsComponent, UsedInBlendsComponent,
    BlendRebalancesComponent],
  imports: [
      MineraCommonModule,
      // the account autocomplete
      HomeModule,
      AccountMgmtRoutingModule
  ]
})
export class AccountmgmtModule { }
