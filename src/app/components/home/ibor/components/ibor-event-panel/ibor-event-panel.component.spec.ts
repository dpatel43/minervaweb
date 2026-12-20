/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {SimpleChange} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {Page} from '../../../../../models/page';
import {eventTerms, IborCorporateAction, IborEventAccount} from '../../data/ibor';
import {IborService} from '../../services/ibor.service';
import {IborEventLegs, IborEventPanelComponent} from './ibor-event-panel.component';

describe('IborEventPanelComponent', () => {
  let component: IborEventPanelComponent;
  let fixture: ComponentFixture<IborEventPanelComponent>;
  let accounts: jasmine.Spy;

  const event: IborCorporateAction = {
    corporateActionId: 100001, eventId: 'CA1-SPIN-AAPL', kindCode: 'SPINOFF', kindName: 'Spin-off', terms: 'RATIO',
    exDate: '2026-11-10', securityId: 1001, securityName: 'Apple Inc.', ticker: 'AAPL', newSecurityId: 1002,
    newSecurityName: 'Alphabet Inc.', newTicker: 'GOOGL', ratioFrom: 1, ratioTo: 0.1, cashPerShare: null, price: null,
    description: 'Test spin-off', termsText: '0.1 GOOGL per AAPL share'
  };
  const balanced: IborEventAccount = {accountId: 1, accountCode: 'GL050', accountName: 'Global', valueOut: 50000, valueIn: 50000,
    net: 0, balanced: true, legs: 2};
  const off: IborEventAccount = {accountId: 400126, accountCode: 'TT1A', accountName: 'Txn Types 1a Test', valueOut: 50000,
    valueIn: 60000, net: 10000, balanced: false, legs: 2};
  const page = (content: IborEventAccount[], totalElements = content.length) =>
    of({content, totalElements} as Page<IborEventAccount>);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [IborEventPanelComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(IborService);
    spyOn(service, 'findCorporateAction').and.returnValue(of(event));
    accounts = spyOn(service, 'findCorporateActionAccounts').and.returnValue(page([balanced, off]));
    fixture = TestBed.createComponent(IborEventPanelComponent);
    component = fixture.componentInstance;
    component.corporateActionId = 100001;
    component.ngOnChanges({corporateActionId: new SimpleChange(null, 100001, true)});
    fixture.detectChanges();
  });

  it('shows the event\'s terms and its accounts, flagging the one that doesn\'t balance', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('CA1-SPIN-AAPL');
    expect(text).toContain('0.1 GOOGL per AAPL share');
    expect(text).toContain('2 accounts have legs');
    const badges = fixture.nativeElement.querySelectorAll('.status-open') as NodeListOf<HTMLElement>;
    expect(badges.length).toBe(1);
    expect(badges[0].closest('tr')!.textContent).toContain('TT1A');
    expect(accounts).toHaveBeenCalledWith(100001, false, 0, 50);
  });

  it('narrows to the unbalanced accounts and opens an account\'s legs', () => {
    accounts.and.returnValue(page([off]));
    component.onUnbalancedOnly(true);
    fixture.detectChanges();
    expect(accounts).toHaveBeenCalledWith(100001, true, 0, 50);
    expect(fixture.nativeElement.textContent).toContain('1 account doesn\'t balance');

    const opened: IborEventLegs[] = [];
    component.openLegs.subscribe((legs: IborEventLegs) => opened.push(legs));
    (fixture.nativeElement.querySelector('.account-row') as HTMLElement).click();
    expect(opened).toEqual([{event, account: off}]);
  });

  it('puts each kind\'s terms in words', () => {
    expect(eventTerms(event)).toBe('0.1 GOOGL per AAPL share');
    expect(eventTerms({...event, kindCode: 'SPLIT', newSecurityId: null, newTicker: null, ratioFrom: 1, ratioTo: 2}))
      .toBe('2 shares for every 1');
    expect(eventTerms({...event, ratioFrom: 2, ratioTo: 1})).toBe('1 GOOGL per 2 AAPL shares');
    expect(eventTerms({...event, terms: 'CASH', cashPerShare: 25.5})).toBe('25.5 cash per share');
    expect(eventTerms({...event, terms: 'PRICE', price: 100})).toBe('Paid at 100 per 100 of face');
  });
});
