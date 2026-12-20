/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AMOUNT_DIGITS} from '../../../../common/decimals-control/decimals-control.component';
import {IborCorporateAction, IborEventAccount} from '../../data/ibor';
import {IborService} from '../../services/ibor.service';

/** What a click on an account row asks for: that account's legs of the event */
export interface IborEventLegs {
  event: IborCorporateAction;
  account: IborEventAccount;
}

/**
 * A corporate action in the IBOR Workspace: its terms, and its legs added up per account (server-paged, since a
 * widely held security's event can have legs in a million accounts), each flagged when in and out don't net to 0
 * within a cent, as Data Quality's balance check counts them. Unbalanced only narrows the list to those.
 */
@Component({
  selector: 'app-ibor-event-panel',
  templateUrl: './ibor-event-panel.component.html',
  styleUrl: './ibor-event-panel.component.css',
  standalone: false
})
export class IborEventPanelComponent implements OnChanges, OnDestroy {
  @Input({required: true}) corporateActionId!: number;
  @Output() closed = new EventEmitter<void>();
  @Output() openLegs = new EventEmitter<IborEventLegs>();

  readonly amountDigits = AMOUNT_DIGITS;
  readonly pageSize = 50;

  event: IborCorporateAction | null = null;
  accounts: IborEventAccount[] = [];
  totalAccounts = 0;
  pageIndex = 0;
  unbalancedOnly = false;
  loadingAccounts = false;
  accountsLoaded = false;

  private eventRequest?: Subscription;
  private accountsRequest?: Subscription;

  constructor(private iborService: IborService, @Inject(LOCALE_ID) private locale: string) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['corporateActionId']) {
      this.event = null;
      this.pageIndex = 0;
      this.unbalancedOnly = false;
      this.eventRequest?.unsubscribe();
      this.eventRequest = this.iborService.findCorporateAction(this.corporateActionId).subscribe({
        next: event => this.event = event,
        error: () => undefined
      });
      this.loadAccounts();
    }
  }

  ngOnDestroy(): void {
    this.eventRequest?.unsubscribe();
    this.accountsRequest?.unsubscribe();
  }

  onUnbalancedOnly(value: boolean): void {
    this.unbalancedOnly = value;
    this.pageIndex = 0;
    this.loadAccounts();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.loadAccounts();
  }

  onAccount(account: IborEventAccount): void {
    if (this.event) {
      this.openLegs.emit({event: this.event, account});
    }
  }

  get accountsNote(): string {
    const count = this.totalAccounts.toLocaleString(this.locale);
    if (this.unbalancedOnly) {
      return this.totalAccounts === 1 ? '1 account doesn\'t balance' : `${count} accounts don't balance`;
    }
    return this.totalAccounts === 1 ? '1 account has legs' : `${count} accounts have legs`;
  }

  private loadAccounts(): void {
    this.accountsRequest?.unsubscribe();
    this.loadingAccounts = true;
    this.accountsRequest = this.iborService
      .findCorporateActionAccounts(this.corporateActionId, this.unbalancedOnly, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loadingAccounts = false))
      .subscribe({
        next: page => {
          this.accounts = page.content ?? [];
          this.totalAccounts = page.totalElements ?? 0;
          this.accountsLoaded = true;
        },
        error: () => undefined
      });
  }
}
