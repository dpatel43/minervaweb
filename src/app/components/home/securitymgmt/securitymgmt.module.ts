/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MineraCommonModule} from '../../common/minera-common.module';
import {HomeModule} from '../home.module';
import {SecuritymgmtRoutingModule} from './securitymgmt-routing.module';
import {SecuritymgmtComponent} from './securitymgmt.component';
import {SecurityComponent} from './security/security.component';
import {SecurityListComponent} from './security-list/security-list.component';
import {SecurityDetailComponent} from './security-detail/security-detail.component';
import {ClassificationsComponent} from './classifications/classifications.component';
import {ClassificationEditorComponent} from './classifications/classification-editor/classification-editor.component';
import {ClassificationCodePickerComponent} from './classifications/code-picker/code-picker.component';

@NgModule({
  declarations: [SecuritymgmtComponent, SecurityComponent, SecurityListComponent, SecurityDetailComponent, ClassificationsComponent,
    ClassificationEditorComponent, ClassificationCodePickerComponent],
  imports: [
    MineraCommonModule,
    // the country and currency autocompletes
    HomeModule,
    SecuritymgmtRoutingModule
  ]
})
export class SecuritymgmtModule {
}
