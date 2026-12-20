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
import {IborRoutingModule} from './ibor-routing.module';
import {IborComponent} from './ibor.component';
import {IborWorkspaceComponent} from './components/ibor-workspace/ibor-workspace.component';
import {IborGridComponent} from './components/ibor-grid/ibor-grid.component';
import {IborEventPanelComponent} from './components/ibor-event-panel/ibor-event-panel.component';

@NgModule({
  declarations: [IborComponent, IborWorkspaceComponent, IborGridComponent, IborEventPanelComponent],
  imports: [
    MineraCommonModule,
    // the account autocomplete
    HomeModule,
    MatTabsModule,
    IborRoutingModule
  ]
})
export class IborModule {
}
