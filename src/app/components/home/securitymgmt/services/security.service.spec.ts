/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SecurityService} from './security.service';

describe('SecurityService.params', () => {
  it('sends only the fields that are set, plus page, size and sort', () => {
    const params = SecurityService.params({text: 'brk', securityTypeId: 1, sectorCode: '', countryId: 1, status: 'active'},
      {page: 2, size: 50, sort: 'ticker', direction: 'asc'});

    expect(params.toString()).toBe('text=brk&securityTypeId=1&countryId=1&status=active&page=2&size=50&sort=ticker,asc');
  });

  it('leaves the sort out when there is no direction', () => {
    expect(SecurityService.params({}, {page: 0, size: 100, sort: 'ticker', direction: ''}).toString()).toBe('page=0&size=100');
  });
});
