/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, DestroyRef, EventEmitter, Input, OnInit, Optional, Output} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ActivatedRoute} from '@angular/router';
import {finalize} from 'rxjs/operators';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {AssistantContextService} from '../../../../../services/ai/assistant-context.service';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ReportViewService} from '../../services/report-view.service';
import {
  DateRule, END_RULES, ReportCriteria, ReportDefinition, ReportType, ReportViewState, START_RULES, Visibility
} from '../../data/report-views/report-view';

/** What a screen does with a view the user opened; view null is the built-in Default */
export interface OpenView {
  view: ReportDefinition | null;
  /** Keep the screen's account, dates and options; only the columns and row options change */
  layoutOnly: boolean;
}

/** The Save dialog's fields */
interface ViewDialog {
  mode: 'new' | 'update' | 'delete';
  name: string;
  description: string;
  visibility: Visibility;
  aclGroup: { id: number; displayValue: string } | null;
  /** Save the account, benchmark, profile, period, options and dates too, not only the layout */
  withCriteria: boolean;
  endRule: string;
  startRule: string;
  startCount: number;
  saving: boolean;
  error: string;
}

/**
 * The Views menu of a report screen's toolbar: the built-in Default, the user's saved views and those shared with
 * them. Opening one hands it to the screen (open); Save as / Save changes take the screen's state from capture().
 * The open view is remembered per screen (storageKey + '.view'); the screen keeps its own working layout.
 */
@Component({
  selector: 'app-report-views-menu',
  templateUrl: './report-views-menu.component.html',
  styleUrl: './report-views-menu.component.css',
  standalone: false
})
export class ReportViewsMenuComponent implements OnInit {

  @Input({required: true}) reportType!: ReportType;
  /** e.g. minerva.pmaHistory */
  @Input({required: true}) storageKey!: string;
  /** The screen's criteria and layout now */
  @Input({required: true}) capture!: () => ReportViewState;
  @Output() open = new EventEmitter<OpenView>();

  readonly endRules = END_RULES;
  readonly startRules = START_RULES;
  readonly aclGroupCacheName = 'aclGroupCache';

  /** The open view; null = Default */
  current: ReportDefinition | null = null;
  mine: ReportDefinition[] = [];
  shared: ReportDefinition[] = [];
  listLoading = false;
  listError = '';
  /** Opening a view keeps the screen's criteria */
  layoutOnly = false;
  dialog: ViewDialog | null = null;

  /** This screen's tab, to take a report run from the Reports screen (ReportLinkService) */
  private readonly tabUrl: string | null;

  constructor(private views: ReportViewService, private links: ReportLinkService, private destroyRef: DestroyRef,
              @Optional() route: ActivatedRoute | null) {
    this.tabUrl = route?.snapshot ? AssistantContextService.tabUrlOf(route) : null;
  }

  /** Save changes and Delete: the user's own view, or a shared one they may edit (EDIT_SHARED_REPORTS) */
  get canEdit(): boolean {
    return !!this.current && (!!this.current.mine || !!this.current.editable);
  }

  get hasStartDate(): boolean {
    return this.reportType !== 'SUMMARY';
  }

  get currentName(): string {
    return this.current?.name ?? 'Default';
  }

  ngOnInit(): void {
    this.layoutOnly = this.read('.viewLayoutOnly') === 'true';
    // A report run from the Reports screen: opened with its criteria whatever the layout-only switch says
    this.links.pending$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const link = this.tabUrl ? this.links.take(this.tabUrl) : null;
      if (link && link.view.reportType === this.reportType) {
        this.current = link.view;
        this.remember(link.view);
        // After the screen's first check: opening changes its form and starts a Retrieve
        Promise.resolve().then(() => this.open.emit({view: link.view, layoutOnly: false}));
      }
    });
    if (this.current) {
      return;
    }
    const id = Number(this.read('.view'));
    if (id > 0) {
      // Only the name and rights: the screen restored its own working layout already
      this.views.findView(id).subscribe({
        next: view => this.current = view,
        error: () => this.remember(null)
      });
    }
  }

  /** The list, read each time the menu opens: others may have shared or removed views since */
  loadList() {
    this.listLoading = true;
    this.listError = '';
    this.views.findViews(this.reportType).pipe(finalize(() => this.listLoading = false)).subscribe({
      next: page => {
        const all = page.content ?? [];
        this.mine = all.filter(v => v.mine);
        this.shared = all.filter(v => !v.mine);
        // Pick up a rename or a version change of the open view
        if (this.current) {
          this.current = all.find(v => v.reportId === this.current!.reportId) ?? this.current;
        }
      },
      error: e => this.listError = apiErrorMessage(e)
    });
  }

  openDefault() {
    this.current = null;
    this.remember(null);
    this.open.emit({view: null, layoutOnly: this.layoutOnly});
  }

  openView(summary: ReportDefinition) {
    // The full view: the list leaves out the names of its account, benchmark and profile
    this.views.findView(summary.reportId!).subscribe({
      next: view => {
        this.current = view;
        this.remember(view);
        this.open.emit({view, layoutOnly: this.layoutOnly});
      },
      error: e => this.listError = apiErrorMessage(e)
    });
  }

  toggleLayoutOnly() {
    this.layoutOnly = !this.layoutOnly;
    this.write('.viewLayoutOnly', String(this.layoutOnly));
  }

  saveAs() {
    this.dialog = this.newDialog('new', null);
  }

  saveChanges() {
    if (this.canEdit) {
      this.dialog = this.newDialog('update', this.current);
    }
  }

  confirmDelete() {
    if (this.canEdit) {
      this.dialog = this.newDialog('delete', this.current);
    }
  }

  copyCurrent() {
    if (!this.current || this.current.mine) {
      return;
    }
    this.views.copy(this.current).subscribe({
      next: copy => {
        this.current = copy;
        this.remember(copy);
      },
      error: e => this.listError = apiErrorMessage(e)
    });
  }

  closeDialog() {
    this.dialog = null;
  }

  submitDialog() {
    const d = this.dialog;
    if (!d || d.saving) {
      return;
    }
    d.error = '';
    if (d.mode === 'delete') {
      d.saving = true;
      this.views.delete(this.current!).pipe(finalize(() => d.saving = false)).subscribe({
        next: () => {
          this.dialog = null;
          this.openDefault();
        },
        error: e => d.error = apiErrorMessage(e)
      });
      return;
    }
    if (!d.name.trim()) {
      d.error = 'Give the view a name.';
      return;
    }
    if (d.visibility === 'GROUP' && !d.aclGroup?.id) {
      d.error = 'Choose the ACL group to share the view with.';
      return;
    }
    const state = this.capture();
    const view: ReportDefinition = {
      reportId: d.mode === 'update' ? this.current!.reportId : undefined,
      version: d.mode === 'update' ? this.current!.version : undefined,
      name: d.name.trim(),
      description: d.description.trim() || undefined,
      reportType: this.reportType,
      visibility: d.visibility,
      aclGroupId: d.visibility === 'GROUP' ? d.aclGroup!.id : undefined,
      criteria: d.withCriteria ? this.withRules(state.criteria, d) : {},
      layout: state.layout
    };
    d.saving = true;
    this.views.save(view).pipe(finalize(() => d.saving = false)).subscribe({
      next: saved => {
        this.current = saved;
        this.remember(saved);
        this.dialog = null;
      },
      error: e => d.error = apiErrorMessage(e)
    });
  }

  /** The screen's criteria with the dates as the dialog chose: fixed (as entered) or a rule */
  private withRules(criteria: ReportCriteria, d: ViewDialog): ReportCriteria {
    const result: ReportCriteria = {...criteria};
    result.endDate = this.rule(d.endRule, criteria.endDate);
    if (this.hasStartDate) {
      result.startDate = d.startRule === 'MONTHS_BACK' || d.startRule === 'YEARS_BACK'
        ? {rule: d.startRule, count: Math.max(1, Math.round(d.startCount || 1))}
        : this.rule(d.startRule, criteria.startDate);
    } else {
      delete result.startDate;
    }
    return result;
  }

  private rule(rule: string, entered: DateRule | undefined): DateRule | undefined {
    return rule === 'FIXED' ? (entered?.date ? {rule: 'FIXED', date: entered.date} : undefined) : {rule};
  }

  private newDialog(mode: ViewDialog['mode'], view: ReportDefinition | null): ViewDialog {
    const criteria = view?.criteria ?? {};
    return {
      mode,
      name: view?.name ?? '',
      description: view?.description ?? '',
      visibility: view?.visibility ?? 'PRIVATE',
      aclGroup: view?.aclGroupId != null ? {id: view.aclGroupId, displayValue: view.aclGroupName ?? String(view.aclGroupId)} : null,
      withCriteria: view ? Object.keys(criteria).some(k => (criteria as any)[k] != null && !k.startsWith('resolved') && !k.endsWith('Name')) : true,
      endRule: criteria.endDate?.rule ?? 'FIXED',
      startRule: criteria.startDate?.rule ?? 'FIXED',
      startCount: criteria.startDate?.count ?? 12,
      saving: false,
      error: ''
    };
  }

  /** "Shared with RPT Group", "Shared with everyone", "Only you" */
  sharing(view: ReportDefinition): string {
    return view.visibility === 'ALL' ? 'Shared with everyone'
      : view.visibility === 'GROUP' ? `Shared with ${view.aclGroupName ?? 'an ACL group'}` : 'Only you';
  }

  private remember(view: ReportDefinition | null) {
    this.write('.view', view?.reportId != null ? String(view.reportId) : '');
  }

  private read(suffix: string): string | null {
    try {
      return localStorage.getItem(this.storageKey + suffix);
    } catch {
      return null;
    }
  }

  private write(suffix: string, value: string) {
    try {
      localStorage.setItem(this.storageKey + suffix, value);
    } catch {
      // storage unavailable: not remembered
    }
  }
}
