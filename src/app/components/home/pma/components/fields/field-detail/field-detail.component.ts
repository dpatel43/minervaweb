/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges} from '@angular/core';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {TabService} from '../../../../../../services/tabs/tab.service';
import {FIELD_TYPE_NOTES, FieldDetail, FieldLink, formatName} from '../../../data/field-catalog';
import {optionName, TransactionTypeOption} from '../../../data/transaction-type';
import {FieldCatalogService} from '../../../services/field-catalog.service';
import {TransactionTypeService} from '../../../services/transaction-type.service';

/** One row of a field's setup: a property in words, and the field it names when it names one */
export interface SetupRow {
  label: string;
  value: string;
  link?: FieldLink;
}

/** The properties a type's setup shows, in order, with their labels; the rest are only under All settings */
const SETUP: { [type: string]: [string, string][] } = {
  TIME: [['DOMAIN', 'Read from'], ['DOMAIN_PROP', 'Value'], ['BEGIN', 'Taken at']],
  TRANSACTION: [['DOMAIN_PROP', 'Adds up']],
  CALCULATED: [['SCRIPT_PATH', 'Script'], ['AGGREGATE_FUNCTION', 'Aggregated by']],
  COMPOSITE: [['SECURITY_FIELD', 'On security rows'], ['CATEGORY_FIELD', 'On group rows'], ['AGGREGATE_FUNCTION', 'Aggregated by'],
    ['SMOOTH_RETURN_FIELD', 'Smoothing return']],
  ROLLUP: [['CHILD_FIELD', 'Adds up']],
  DIFFERENCE: [['MINUEND_FIELD', 'A'], ['SUBTRAHEND_FIELD', 'Minus B'], ['MINUEND_RETURN', 'A\'s return'],
    ['SUBTRAHEND_RETURN', 'B\'s return']]
};

/**
 * A calculation field, read only: what it is, how its value is worked out (its setup; for a Transaction field the
 * transactions it counts, for a Calculated field its script), the fields it reads and the fields that read it. A field
 * named here opens in turn (`follow`), so the user can walk a return down to its transactions.
 */
@Component({
  selector: 'app-field-detail',
  templateUrl: './field-detail.component.html',
  styleUrls: ['./field-detail.component.css'],
  standalone: false
})
export class FieldDetailComponent implements OnInit, OnChanges, OnDestroy {
  @Input() fieldId!: number;
  /** The names of the fields opened so far, this one last */
  @Input() trail: string[] = [];
  @Output() back = new EventEmitter<void>();
  @Output() follow = new EventEmitter<number>();
  /** A breadcrumb step: its index in the trail, -1 for the list */
  @Output() goTo = new EventEmitter<number>();

  detail: FieldDetail | null = null;
  setup: SetupRow[] = [];
  loading = false;
  error: string | null = null;
  private roles: TransactionTypeOption[] = [];
  private request?: Subscription;
  private options?: Subscription;

  constructor(private catalog: FieldCatalogService, private transactionTypes: TransactionTypeService, private tabs: TabService) {
  }

  ngOnInit(): void {
    this.options = this.transactionTypes.options().subscribe({next: o => this.roles = o?.roles ?? [], error: () => undefined});
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['fieldId']) {
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.options?.unsubscribe();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.error = null;
    this.request = this.catalog.findField(this.fieldId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: detail => {
          this.detail = detail;
          this.setup = this.buildSetup(detail);
        },
        error: error => {
          this.detail = null;
          this.error = apiErrorMessage(error);
        }
      });
  }

  get typeNote(): string {
    return this.detail ? FIELD_TYPE_NOTES[this.detail.field.type] ?? '' : '';
  }

  get formatName(): string {
    return this.detail ? formatName(this.detail.field.displayFormat) : '';
  }

  /** The raw properties, by name */
  get properties(): [string, string][] {
    return this.detail ? Object.entries(this.detail.properties) : [];
  }

  roleName(code: string): string {
    return optionName(this.roles, code);
  }

  open(link: FieldLink): void {
    if (link.fieldId) {
      this.follow.emit(link.fieldId);
    }
  }

  openTransactionTypes(): void {
    this.tabs.open('/home/pma/transaction-types', 'Transaction Types');
  }

  trackLink(index: number, link: FieldLink): string {
    return `${link.name}|${link.via}`;
  }

  private buildSetup(detail: FieldDetail): SetupRow[] {
    const rows: SetupRow[] = [];
    for (const [property, label] of SETUP[detail.field.type] ?? []) {
      const value = detail.properties[property];
      if (value == null) {
        continue;
      }
      if (property === 'BEGIN') {
        rows.push({label, value: value === 'Y' ? 'Start of the period' : 'End of the period'});
        continue;
      }
      rows.push({label, value, link: detail.uses.find(l => l.name === value && l.via !== 'Script')});
    }
    return rows;
  }
}
