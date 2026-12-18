/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {TestBed} from '@angular/core/testing';
import {HttpTestingController} from '@angular/common/http/testing';
import {apiTestingProviders} from '../testing/test-providers';
import {AccessService, Actions} from './access.service';

describe('AccessService', () => {
  let service: AccessService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: apiTestingProviders});
    service = TestBed.inject(AccessService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const answer = () => http.expectOne(r => r.url.endsWith('/api/user/permittedActions'));

  it('allows only the listed actions once they are in', () => {
    service.load();
    answer().flush(['STAFF_USER', 'VIEW_ACL_GROUP']);
    expect(service.can(Actions.VIEW_ACL_GROUP)).toBeTrue();
    expect(service.can(Actions.EDIT_ACL_GROUP)).toBeFalse();
  });

  it('shows everything until the list is in, or when it can\'t be read: the server decides', () => {
    service.load();
    expect(service.can(Actions.EDIT_ACL_GROUP)).toBeTrue();
    answer().flush('gone', {status: 404, statusText: 'Not Found'});
    expect(service.can(Actions.EDIT_ACL_GROUP)).toBeTrue();
  });

  it('reads the list once per sign-in', () => {
    service.load();
    service.load();
    answer().flush([]);
    expect(service.can(Actions.CREATE_STAFF_USER)).toBeFalse();
    service.reset();
    expect(service.can(Actions.CREATE_STAFF_USER)).toBeTrue();
    service.load();
    answer().flush(['CREATE_STAFF_USER']);
    expect(service.can(Actions.CREATE_STAFF_USER)).toBeTrue();
  });
});
