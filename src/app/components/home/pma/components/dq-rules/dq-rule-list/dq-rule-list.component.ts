/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, LOCALE_ID, OnDestroy, OnInit, Output} from '@angular/core';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Sort} from '@angular/material/sort';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {Page} from '../../../../../../models/page';
import {
  conditionText, DataQualityRule, frequencyName, levelName, RULE_FREQUENCIES, RULE_LEVELS, RulePageRequest, RuleSearch, RuleValue,
  valueLabel
} from '../../../data/data-quality';
import {DataQualityRuleService} from '../../../services/data-quality-rule.service';

export interface RuleColumn {
  key: string;
  label: string;
  kind: 'text' | 'id' | 'level' | 'frequency' | 'scope' | 'condition' | 'breakValue' | 'active' | 'updated';
  width: number;
  /** The API's sort key; none: not sortable */
  sort?: string;
  /** Takes the room left when the table is wider than the columns, so the others keep their set widths */
  fill?: boolean;
}

export const RULE_COLUMNS: RuleColumn[] = [
  {key: 'ruleId', label: 'ID', kind: 'id', width: 60, sort: 'ruleId'},
  {key: 'name', label: 'Name', kind: 'text', width: 200, sort: 'name'},
  {key: 'level', label: 'Level', kind: 'level', width: 100, sort: 'ruleLevel'},
  {key: 'frequency', label: 'Frequency', kind: 'frequency', width: 90, sort: 'frequency'},
  {key: 'scope', label: 'Accounts', kind: 'scope', width: 160, sort: 'profileName'},
  {key: 'condition', label: 'Breaks when', kind: 'condition', width: 360, fill: true},
  {key: 'breakValue', label: 'Break value', kind: 'breakValue', width: 130},
  {key: 'active', label: 'Active', kind: 'active', width: 90, sort: 'active'},
  {key: 'updated', label: 'Last changed', kind: 'updated', width: 180, sort: 'updatedAt'}
];

/** Where a rule's accounts come from, when it has no profile */
export const ALL_FUNDS = 'All active Funds';

@Component({
  selector: 'app-dq-rule-list',
  templateUrl: './dq-rule-list.component.html',
  styleUrls: ['./dq-rule-list.component.css'],
  standalone: false
})
export class DqRuleListComponent implements OnInit, OnDestroy {
  /** The rule id of the row the user picked */
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();

  readonly columns = RULE_COLUMNS;
  readonly displayedColumns = RULE_COLUMNS.map(c => c.key);
  readonly totalWidth = RULE_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly levels = RULE_LEVELS;
  readonly frequencies = RULE_FREQUENCIES;
  readonly pageSizeOptions = [50, 100, 250, 500];
  readonly form: FormGroup;

  /** For the value names in the conditions; the list shows the API's names until they arrive */
  values: RuleValue[] = [];

  /** The search the table shows; the form may have been edited since */
  search: RuleSearch = {};
  rows: DataQualityRule[] = [];
  totalRows = 0;
  pageIndex = 0;
  pageSize = 100;
  /** The column key and direction; the API gets the column's sort key */
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;

  private request?: Subscription;
  private readonly lookups = new Subscription();

  constructor(formBuilder: FormBuilder, private ruleService: DataQualityRuleService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      level: new UntypedFormControl(''),
      frequency: new UntypedFormControl(''),
      active: new UntypedFormControl('')
    });
  }

  ngOnInit(): void {
    this.lookups.add(this.ruleService.findValues().subscribe({next: v => this.values = v ?? [], error: () => undefined}));
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.lookups.unsubscribe();
  }

  onSubmit(): void {
    const {text, level, frequency, active} = this.form.value;
    this.search = {
      text: text?.trim() || undefined,
      level: level || undefined,
      frequency: frequency || undefined,
      active: active || undefined
    };
    this.pageIndex = 0;
    this.load();
  }

  onReset(): void {
    this.form.reset({text: '', level: '', frequency: '', active: ''});
    this.onSubmit();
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

  pageRequest(): RulePageRequest {
    const key = this.columns.find(c => c.key === this.sort.active)?.sort ?? '';
    return {page: this.pageIndex, size: this.pageSize, sort: this.sort.direction ? key : '', direction: this.sort.direction};
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.ruleService.findRules(this.search, this.pageRequest())
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (page: Page<DataQualityRule>) => {
          this.rows = page.content ?? [];
          this.totalRows = page.totalElements ?? 0;
          this.loaded = true;
        },
        // the page alert shows the API's message; keep what was on screen
        error: () => undefined
      });
  }

  get filterNotes(): string[] {
    const notes: string[] = [];
    if (this.search.text) {
      notes.push(`Name or description contains "${this.search.text}"`);
    }
    if (this.search.level) {
      notes.push(`Level ${levelName(this.search.level)}`);
    }
    if (this.search.frequency) {
      notes.push(frequencyName(this.search.frequency));
    }
    if (this.search.active) {
      notes.push(this.search.active === 'true' ? 'Active' : 'Inactive');
    }
    return notes;
  }

  get hasFilters(): boolean {
    return this.filterNotes.length > 0;
  }

  get emptyNote(): string {
    return this.hasFilters ? `No rules match: ${this.filterNotes.join(', ')}.` : 'No rules yet. Create one with New rule.';
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 rules';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} rules`;
  }

  levelText(row: DataQualityRule): string {
    return levelName(row.level);
  }

  frequencyText(row: DataQualityRule): string {
    return frequencyName(row.frequency);
  }

  scopeText(row: DataQualityRule): string {
    return row.profileId ? (row.profileName ?? `Profile ${row.profileId}`) : ALL_FUNDS;
  }

  conditionText(row: DataQualityRule): string {
    return conditionText(row.condition, this.values);
  }

  breakValueText(row: DataQualityRule): string {
    return valueLabel(this.values, row.breakValue);
  }
}
