/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnDestroy, OnInit} from '@angular/core';
import {forkJoin, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {matchesText, optionName, TransactionType, TransactionTypeOptions} from '../../data/transaction-type';
import {TransactionTypeService} from '../../services/transaction-type.service';

/**
 * The transaction types, shipped and the users' own, with how the calculations treat each (role and sign). They are
 * few, so the search and the inactive toggle work on the loaded list. A type, or New type, opens the editor in place.
 */
@Component({
  selector: 'app-transaction-types',
  templateUrl: './transaction-types.component.html',
  styleUrls: ['./transaction-types.component.css'],
  standalone: false
})
export class TransactionTypesComponent implements OnInit, OnDestroy {
  types: TransactionType[] = [];
  options: TransactionTypeOptions = {roles: [], categories: []};
  text = '';
  category = '';
  showInactive = false;
  loading = false;
  loaded = false;
  error: string | null = null;
  /** The type whose editor shows instead of the list: '' is a new one */
  openCode: string | null = null;

  private load?: Subscription;

  constructor(private typeService: TransactionTypeService, private access: AccessService) {
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_TRANSACTION_TYPES);
  }

  get shown(): TransactionType[] {
    return this.types.filter(t => (this.showInactive || t.active) && (!this.category || t.category === this.category)
      && matchesText(t, this.text));
  }

  get inactiveCount(): number {
    return this.types.filter(t => !t.active).length;
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
  }

  roleName(code: string): string {
    return optionName(this.options.roles, code);
  }

  categoryName(code: string): string {
    return optionName(this.options.categories, code);
  }

  open(code: string): void {
    this.openCode = code;
  }

  /** Back from the editor: the list as it is now */
  close(): void {
    this.openCode = null;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = forkJoin({types: this.typeService.findTypes(), options: this.typeService.options()})
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: ({types, options}) => {
          this.types = types ?? [];
          this.options = options ?? {roles: [], categories: []};
          this.loaded = true;
          this.error = null;
        },
        error: error => {
          this.loaded = true;
          this.error = apiErrorMessage(error);
        }
      });
  }

  trackType(index: number, type: TransactionType): string {
    return type.code;
  }
}
