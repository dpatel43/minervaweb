/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, LOCALE_ID, OnDestroy} from '@angular/core';
import {formatDate} from '@angular/common';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {IborKind, IborSelection} from '../../data/ibor';
import {IborEventLegs} from '../ibor-event-panel/ibor-event-panel.component';
import {IborLink, IborLinkService} from '../../../../../services/ibor-link.service';
import {Subscription} from 'rxjs';

/**
 * IBOR Workspace: positions, transactions and corporate actions, one tab each. A click on an event (a leg's
 * Corporate action cell, or an event row) opens the event panel beside the tabs; an account there shows its legs of
 * the event in Transactions.
 *  The filter bar's account and dates are all
 * optional (left empty, they don't filter); each tab pages, sorts and filters by security on the server.
 * Another screen can open it with a search (IborLinkService, e.g. a Performance History row): the filter bar is
 * filled in and retrieved, and a security goes into both grids' security filter.
 */
@Component({
  selector: 'app-ibor-workspace',
  templateUrl: './ibor-workspace.component.html',
  styleUrl: './ibor-workspace.component.css',
  standalone: false
})
export class IborWorkspaceComponent implements OnDestroy {
  readonly tabs: { kind: IborKind, label: string }[] = [
    {kind: 'positions', label: 'Positions'},
    {kind: 'transactions', label: 'Transactions'},
    {kind: 'corporateActions', label: 'Corporate Actions'}
  ];
  readonly form: FormGroup;
  readonly check: FormCheck;
  readonly maxDate = today();

  selection: IborSelection | null = null;
  activeTab = 0;
  /** The corporate action shown in the panel, null when it is closed */
  openEventId: number | null = null;

  private readonly links: Subscription;

  constructor(formBuilder: FormBuilder, @Inject(LOCALE_ID) private locale: string, private iborLinks: IborLinkService) {
    this.form = formBuilder.group({
      account: new UntypedFormControl(null, [FormValidators.picked]),
      start: new UntypedFormControl(null, [FormValidators.notFuture]),
      end: new UntypedFormControl(null, [FormValidators.notFuture])
    }, {validators: [FormValidators.dateOrder()]});
    this.check = new FormCheck(this.form);
    // Created by the link's navigation, or already open: either way the pending link arrives here
    this.links = this.iborLinks.pending$.subscribe(link => link && this.openLink(link));
  }

  ngOnDestroy(): void {
    this.links.unsubscribe();
  }

  onSubmit(): void {
    if (!this.check.submit()) {
      return;
    }
    this.retrieve();
  }

  onOpenEvent(corporateActionId: number): void {
    this.openEventId = corporateActionId;
  }

  /** The account's legs of the event: Transactions for that account on the ex-date, only that event's */
  onOpenLegs(legs: IborEventLegs): void {
    this.form.reset({
      account: {id: legs.account.accountId, displayValue: legs.account.accountName},
      start: localDate(legs.event.exDate),
      end: localDate(legs.event.exDate)
    });
    this.activeTab = this.tabIndex('transactions');
    this.retrieve(undefined, {corporateActionId: legs.event.corporateActionId, eventLabel: legs.event.eventId});
  }

  private tabIndex(kind: IborKind): number {
    return this.tabs.findIndex(t => t.kind === kind);
  }

  /** Fills the filter bar with the link's search and retrieves, as if the user had typed it */
  private openLink(link: IborLink): void {
    this.iborLinks.taken();
    this.form.reset({
      account: {id: link.accountId, displayValue: link.accountName ?? String(link.accountId)},
      start: localDate(link.startDate),
      end: localDate(link.endDate)
    });
    if (link.tab) {
      this.activeTab = this.tabIndex(link.tab);
    }
    this.retrieve(link.securityId != null ? String(link.securityId) : undefined);
  }

  private retrieve(securityText?: string, event?: Pick<IborSelection, 'corporateActionId' | 'eventLabel'>): void {
    const {account, start, end} = this.form.value;
    // a new object, so both tabs see a change even when the same values are retrieved again
    this.selection = {
      accountId: account?.id ?? undefined,
      accountName: account?.id ? (account.displayValue ?? String(account.id)) : undefined,
      startDate: start ? formatDate(start, 'yyyy-MM-dd', this.locale) : undefined,
      endDate: end ? formatDate(end, 'yyyy-MM-dd', this.locale) : undefined,
      ...(securityText !== undefined ? {securityText} : {}),
      ...(event ?? {})
    };
  }
}

/** A yyyy-MM-dd date as local midnight, like the datepicker's */
function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
