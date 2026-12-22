/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NgModule} from '@angular/core';
import {MineraCommonModule} from '../../common/minera-common.module';
import {HomeModule} from '../home.module';
import {ReportViewsModule} from '../pma/components/report-views/report-views.module';
import {ReportsRoutingModule} from './reports-routing.module';
import {ReportsComponent} from './reports.component';
import {ReportsWorkspaceComponent} from './components/reports-workspace/reports-workspace.component';
import {ReportListComponent} from './components/report-list/report-list.component';
import {ReportBuilderComponent} from './components/report-builder/report-builder.component';
import {ReportPreviewComponent} from './components/report-preview/report-preview.component';
import {ReportDocumentsComponent} from './components/report-documents/report-documents.component';
import {ReportBrandingComponent} from './components/report-branding/report-branding.component';
import {ReportTemplatesComponent} from './components/report-templates/report-templates.component';
import {ReportTemplateEditorComponent} from './components/report-template-editor/report-template-editor.component';
import {TemplateMakePdfComponent} from './components/template-make-pdf/template-make-pdf.component';
import {ReportSchedulesComponent} from './components/report-schedules/report-schedules.component';
import {ReportScheduleEditorComponent} from './components/report-schedule-editor/report-schedule-editor.component';
import {ScheduleRunsComponent} from './components/schedule-runs/schedule-runs.component';

/** Reports: the saved reports of every type, the report builder, Run, documents and document templates (custom reports) */
@NgModule({
  declarations: [ReportsComponent, ReportsWorkspaceComponent, ReportListComponent, ReportBuilderComponent, ReportPreviewComponent,
    ReportDocumentsComponent, ReportBrandingComponent, ReportTemplatesComponent, ReportTemplateEditorComponent, TemplateMakePdfComponent,
    ReportSchedulesComponent, ReportScheduleEditorComponent, ScheduleRunsComponent],
  imports: [
    MineraCommonModule,
    HomeModule,
    ReportViewsModule,
    ReportsRoutingModule
  ]
})
export class ReportsModule {
}
