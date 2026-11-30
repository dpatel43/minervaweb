import { NgModule } from '@angular/core';
import {MineraCommonModule} from "../../common/minera-common.module";
import {AccountMgmtRoutingModule} from "./account-mgmt-routing.module";
import {HomeModule} from "../home.module";
import { AccountComponent } from './account/account.component';
import { AccountmgmtComponent } from './accountmgmt.component';

@NgModule({
  declarations: [AccountmgmtComponent, AccountComponent],
  imports: [
      MineraCommonModule,
      // the currency autocomplete
      HomeModule,
      AccountMgmtRoutingModule
  ]
})
export class AccountmgmtModule { }
