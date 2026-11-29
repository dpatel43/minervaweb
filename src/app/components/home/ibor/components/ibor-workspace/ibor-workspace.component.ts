/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, LOCALE_ID} from '@angular/core';
import {formatDate} from '@angular/common';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {IborKind, IborSelection} from '../../data/ibor';

/**
 * IBOR Workspace: positions and transactions, one tab each. The filter bar's account and dates are all
 * optional (left empty, they don't filter); each tab pages, sorts and filters by security on the server.
 */
@Component({
  selector: 'app-ibor-workspace',
  templateUrl: './ibor-workspace.component.html',
  styleUrl: './ibor-workspace.component.css',
  standalone: false
})
export class IborWorkspaceComponent {
  readonly tabs: { kind: IborKind, label: string }[] = [
    {kind: 'positions', label: 'Positions'},
    {kind: 'transactions', label: 'Transactions'}
  ];
  readonly form: FormGroup;
  readonly check: FormCheck;
  readonly maxDate = today();

  selection: IborSelection | null = null;
  activeTab = 0;

  constructor(formBuilder: FormBuilder, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      account: new UntypedFormControl(null, [FormValidators.picked]),
      start: new UntypedFormControl(null, [FormValidators.notFuture]),
      end: new UntypedFormControl(null, [FormValidators.notFuture])
    }, {validators: [FormValidators.dateOrder()]});
    this.check = new FormCheck(this.form);
  }

  onSubmit(): void {
    if (!this.check.submit()) {
      return;
    }
    const {account, start, end} = this.form.value;
    // a new object, so both tabs see a change even when the same values are retrieved again
    this.selection = {
      accountId: account?.id ?? undefined,
      accountName: account?.id ? (account.displayValue ?? String(account.id)) : undefined,
      startDate: start ? formatDate(start, 'yyyy-MM-dd', this.locale) : undefined,
      endDate: end ? formatDate(end, 'yyyy-MM-dd', this.locale) : undefined
    };
  }
}
