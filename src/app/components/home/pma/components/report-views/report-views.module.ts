/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {ReportViewsMenuComponent} from './report-views-menu.component';
import {ReportColumnChooserComponent} from './report-column-chooser.component';

/** The Views menu and the column chooser: on the PMA report screens and in the Reports screen's builder */
@NgModule({
  declarations: [ReportViewsMenuComponent, ReportColumnChooserComponent],
  imports: [MineraCommonModule, HomeModule],
  exports: [ReportViewsMenuComponent, ReportColumnChooserComponent]
})
export class ReportViewsModule {
}
