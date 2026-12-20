/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MineraCommonModule} from "../../common/minera-common.module";
import {HomeModule} from "../home.module";
import {PmaComponent} from './pma.component';
import {PmaRoutingModule} from "./pma-routing.module";
import {FieldComponent} from './components/field/field.component';
import {FieldListComponent} from './components/field/field-list.component';
import {FieldDetailComponent} from './components/field/field-detail.component';
import {TimeFieldComponent} from "./components/field/time-field/time-field.component";
import {TransactionFieldComponent} from "./components/field/transaction-field/transaction-field.component";
import {StoreModule} from "@ngrx/store";
import {field} from "./store/reducers/field.reducers";
import {EffectsModule} from "@ngrx/effects";
import {FieldEffects} from "./store/effects/field.effects";
import {StoreDevtoolsModule} from "@ngrx/store-devtools";
import {environment} from "../../../../environments/environment";
import {ProcessorComponent} from './components/processor/processor.component';
import {PMAExportComponent} from './components/pmaexport/pmaexport.component';
import {PmaReturnChartsComponent} from './components/return-charts/pma-return-charts.component';
import {PmaHistoryComponent} from './components/pma-history//pma-history.component';
import {AttributionComponent} from './components/attribution/attribution.component';
import {AttributionChartsComponent} from './components/attribution/attribution-charts.component';
import {DashboardComponent} from './components/dashboard/dashboard.component';
import {DivergingBarsComponent} from './components/dashboard/diverging-bars.component';
import {CumulativeReturnChartComponent} from './components/dashboard/cumulative-return-chart.component';
import {AgGridAngular} from "@ag-grid-community/angular";
import {ProfileComponent} from './components/profile/profile.component';
import {ProfileListComponent} from './components/profile/profile-list/profile-list.component';
import {ProfileDetailComponent} from './components/profile/profile-detail/profile-detail.component';
import {DqRulesComponent} from './components/dq-rules/dq-rules.component';
import {DqRuleListComponent} from './components/dq-rules/dq-rule-list/dq-rule-list.component';
import {DqRuleDetailComponent} from './components/dq-rules/dq-rule-detail/dq-rule-detail.component';
import {DqConditionGroupComponent} from './components/dq-rules/dq-condition-group/dq-condition-group.component';
import {DataQualityComponent} from './components/data-quality/data-quality.component';
import {DqWorkspaceComponent} from './components/data-quality/dq-workspace/dq-workspace.component';
import {DqRunsComponent} from './components/data-quality/dq-runs/dq-runs.component';
import {DqBreakAccountsComponent} from './components/data-quality/dq-break-accounts/dq-break-accounts.component';
import {DqBreaksComponent} from './components/data-quality/dq-breaks/dq-breaks.component';
import {DqBreakPanelComponent} from './components/data-quality/dq-break-panel/dq-break-panel.component';
import {TransactionTypesComponent} from './components/transaction-types/transaction-types.component';
import {TransactionTypeEditorComponent} from './components/transaction-types/transaction-type-editor/transaction-type-editor.component';

@NgModule({
  declarations: [PmaComponent, FieldComponent, FieldListComponent, FieldDetailComponent, TimeFieldComponent, TransactionFieldComponent, ProcessorComponent, PMAExportComponent, PmaReturnChartsComponent, PmaHistoryComponent, AttributionComponent, AttributionChartsComponent, DashboardComponent, DivergingBarsComponent,
    CumulativeReturnChartComponent, ProfileComponent, ProfileListComponent, ProfileDetailComponent,
    DqRulesComponent, DqRuleListComponent, DqRuleDetailComponent, DqConditionGroupComponent,
    DataQualityComponent, DqRunsComponent, DqBreakAccountsComponent, DqBreaksComponent, DqBreakPanelComponent, DqWorkspaceComponent,
    TransactionTypesComponent, TransactionTypeEditorComponent],
  imports: [
    MineraCommonModule,
    PmaRoutingModule,
    HomeModule,
    StoreModule.forFeature('field', field),
    EffectsModule.forFeature([FieldEffects]),
    StoreDevtoolsModule.instrument({maxAge: 25, logOnly: environment.production}),
    AgGridAngular
  ],
  exports: [StoreModule]
})
export class PmaModule {
}
