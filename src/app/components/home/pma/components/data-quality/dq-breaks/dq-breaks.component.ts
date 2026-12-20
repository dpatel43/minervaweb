/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {UntypedFormControl} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Sort} from '@angular/material/sort';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {IborLinkService} from '../../../../../../services/ibor-link.service';
import {
  BreakAccount, BreakActionResult, BreakComment, conditionText, DataQualityBreak, formatRuleValue, MAX_BREAK_ACTION, RuleValue,
  sameValue, statusName, valueLabel
} from '../../../data/data-quality';
import {DataQualityService} from '../../../services/data-quality.service';
import {DqQuery} from '../dq-break-accounts/dq-break-accounts.component';
import {COMMENT_MAX_LENGTH} from '../dq-break-panel/dq-break-panel.component';

/** The Data Quality value of a corporate action's legs that don't net to zero (backend migration 084) */
export const CORPORATE_ACTION_IMBALANCE = 'caImbalance';

export type BreakAction = 'approve' | 'reopen';

export const BREAK_COLUMNS: { key: string, label: string, sort?: string, num?: boolean }[] = [
  {key: 'select', label: ''},
  {key: 'rule', label: 'Rule', sort: 'ruleName'},
  {key: 'security', label: 'Security', sort: 'securityName'},
  {key: 'value', label: 'Break value', sort: 'breakValue', num: true},
  {key: 'now', label: 'Now', num: true},
  {key: 'condition', label: 'Breaks when'},
  {key: 'status', label: 'Status', sort: 'status'},
  {key: 'comments', label: 'Comments'},
  {key: 'actions', label: ''}
];

/**
 * One account's breaks on the date, server-paged and sorted. Rows can be picked (this page only) and approved or
 * reopened with a comment; a row click opens its panel with the values and the comment thread.
 */
@Component({
  selector: 'app-dq-breaks',
  templateUrl: './dq-breaks.component.html',
  styleUrls: ['./dq-breaks.component.css'],
  standalone: false
})
export class DqBreaksComponent implements OnChanges, OnDestroy {
  @Input({required: true}) query!: DqQuery;
  @Input({required: true}) account!: BreakAccount;
  @Input({required: true}) values: RuleValue[] = [];
  /** Breaks were approved, reopened or commented on: the dashboard's counts may have changed */
  @Output() changed = new EventEmitter<void>();
  /** The panel's rule link */
  @Output() editRule = new EventEmitter<number>();

  readonly columns = BREAK_COLUMNS;
  readonly displayedColumns = BREAK_COLUMNS.map(c => c.key);
  readonly pageSizeOptions = [50, 100, 250, 500];
  readonly commentMaxLength = COMMENT_MAX_LENGTH;
  readonly statusName = statusName;
  readonly actionComment = new UntypedFormControl('');

  rows: DataQualityBreak[] = [];
  totalRows = 0;
  pageIndex = 0;
  pageSize = 100;
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;
  error: string | null = null;

  /** Picked rows of this page, by break id */
  readonly selected = new Set<number>();
  /** The row whose panel is open */
  focused: DataQualityBreak | null = null;
  /** Approve or reopen waiting for its comment */
  pendingAction: BreakAction | null = null;
  acting = false;
  actionNote = '';
  actionTried = false;

  private request?: Subscription;

  constructor(private dataQualityService: DataQualityService, private iborLinks: IborLinkService,
              @Inject(LOCALE_ID) private locale: string) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['query'] || changes['account']) {
      this.pageIndex = 0;
      this.focused = null;
      this.cancelAction();
      this.actionNote = '';
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.pageIndex = 0;
    this.load();
  }

  sortKey(): string {
    return this.sort.direction ? (this.columns.find(c => c.key === this.sort.active)?.sort ?? '') : '';
  }

  load(): void {
    if (!this.query || !this.account) {
      return;
    }
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.dataQualityService.findBreaks(this.query.frequency, this.query.date,
      {accountId: this.account.accountId, ruleId: this.query.ruleId, status: this.query.status},
      {page: this.pageIndex, size: this.pageSize, sort: this.sortKey(), direction: this.sort.direction})
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.totalRows = page?.totalElements ?? 0;
          this.loaded = true;
          this.error = null;
          // picks and the panel follow the rows still shown
          const ids = new Set(this.rows.map(r => r.breakId));
          [...this.selected].filter(id => !ids.has(id)).forEach(id => this.selected.delete(id));
          this.focused = this.focused ? this.rows.find(r => r.breakId === this.focused!.breakId) ?? null : null;
        },
        error: error => this.error = apiErrorMessage(error)
      });
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 breaks';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} breaks`;
  }

  get emptyNote(): string {
    return this.query?.status ? `No ${this.query.status.toLowerCase()} breaks for this account.` : 'No breaks for this account.';
  }

  // --- cells ---

  securityLabel(row: DataQualityBreak): string {
    return row.securityId ? (row.securityName ?? `Security ${row.securityId}`) : 'Account total';
  }

  formatValue(row: DataQualityBreak, value: number | null | undefined): string {
    return formatRuleValue(this.values, row.breakValueName, value, this.locale);
  }

  valueName(row: DataQualityBreak): string {
    return valueLabel(this.values, row.breakValueName);
  }

  storedNow(row: DataQualityBreak): number | null | undefined {
    return row.storedValues?.[row.breakValueName];
  }

  /** Stored now isn't what the last run saw: a recalculation since; the next check looks at it again */
  changedSinceRun(row: DataQualityBreak): boolean {
    const now = this.storedNow(row);
    return now !== undefined && !sameValue(now, row.breakValue);
  }

  conditionText(row: DataQualityBreak): string {
    return conditionText(row.condition, this.values);
  }

  isNegative(value: number | null | undefined): boolean {
    return typeof value === 'number' && value < 0;
  }

  // --- picking rows ---

  toggle(row: DataQualityBreak, on: boolean): void {
    if (on) {
      this.selected.add(row.breakId);
    } else {
      this.selected.delete(row.breakId);
    }
  }

  get allSelected(): boolean {
    return this.rows.length > 0 && this.rows.every(r => this.selected.has(r.breakId));
  }

  get someSelected(): boolean {
    return this.selected.size > 0 && !this.allSelected;
  }

  toggleAll(on: boolean): void {
    this.selected.clear();
    if (on) {
      this.rows.forEach(r => this.selected.add(r.breakId));
    }
  }

  /** The picked rows an action can change: open ones for approve, approved ones for reopen */
  actionable(action: BreakAction): DataQualityBreak[] {
    const status = action === 'approve' ? 'OPEN' : 'APPROVED';
    return this.rows.filter(r => this.selected.has(r.breakId) && r.status === status);
  }

  // --- approve and reopen ---

  startAction(action: BreakAction): void {
    this.pendingAction = action;
    this.actionTried = false;
    this.actionNote = '';
    this.actionComment.reset('');
  }

  cancelAction(): void {
    this.pendingAction = null;
    this.actionTried = false;
    this.actionComment.reset('');
  }

  get actionCommentMissing(): boolean {
    return this.actionTried && !(this.actionComment.value ?? '').trim();
  }

  confirmAction(): void {
    const action = this.pendingAction;
    const comment = (this.actionComment.value ?? '').trim();
    this.actionTried = true;
    if (!action || !comment || this.acting) {
      return;
    }
    const ids = this.actionable(action).map(r => r.breakId).slice(0, MAX_BREAK_ACTION);
    if (!ids.length) {
      return;
    }
    this.acting = true;
    const call = action === 'approve' ? this.dataQualityService.approve(ids, comment) : this.dataQualityService.reopen(ids, comment);
    call.pipe(finalize(() => this.acting = false)).subscribe({
      next: result => {
        this.actionNote = this.resultNote(action, result);
        this.cancelAction();
        this.selected.clear();
        this.load();
        this.changed.emit();
      },
      // the page alert shows the API's message, e.g. a run changed one of them meanwhile
      error: () => this.load()
    });
  }

  private resultNote(action: BreakAction, result: BreakActionResult): string {
    const done = result.changed?.length ?? 0;
    const left = result.unchanged?.length ?? 0;
    const verb = action === 'approve' ? 'Approved' : 'Reopened';
    const note = `${verb} ${done} ${done === 1 ? 'break' : 'breaks'}`;
    return left ? `${note}; ${left} left as ${left === 1 ? 'it was' : 'they were'} (changed by someone else meanwhile)` : note;
  }

  // --- the panel and links ---

  focus(row: DataQualityBreak): void {
    this.focused = this.focused?.breakId === row.breakId ? null : row;
  }

  onCommented(comment: BreakComment): void {
    const row = this.rows.find(r => r.breakId === comment.breakId);
    if (row) {
      row.commentCount++;
      row.lastComment = comment.text;
    }
  }

  /** The workspace for the account and the break's days (the month so far for a monthly break), at the security */
  openInIbor(row: DataQualityBreak, event: Event): void {
    event.stopPropagation();
    this.iborLinks.open({
      accountId: row.accountId,
      accountName: row.accountName,
      startDate: row.frequency === 'MONTHLY' ? row.periodStart : row.breakDate,
      endDate: row.breakDate,
      securityId: row.securityId || undefined,
      // a corporate action imbalance is about the account's events: show them, each one's legs a click away
      ...(row.breakValueName === CORPORATE_ACTION_IMBALANCE ? {tab: 'corporateActions' as const} : {})
    });
  }

  trackRow(index: number, row: DataQualityBreak): number {
    return row.breakId;
  }
}
