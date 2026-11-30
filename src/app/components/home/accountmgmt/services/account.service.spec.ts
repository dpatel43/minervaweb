/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {AccountService} from './account.service';

describe('AccountService.params', () => {
  it('sends only the fields that are set, plus page, size and sort', () => {
    const params = AccountService.params({text: 'sp', accountTypeId: 'INDEX', regionId: '', currencyId: 1, status: 'active'},
      {page: 2, size: 50, sort: 'accountName', direction: 'desc'});

    expect(params.toString()).toBe('text=sp&accountTypeId=INDEX&currencyId=1&status=active&page=2&size=50&sort=accountName,desc');
  });

  it('leaves the sort out when there is no direction', () => {
    expect(AccountService.params({}, {page: 0, size: 100, sort: 'accountName', direction: ''}).toString()).toBe('page=0&size=100');
  });
});
