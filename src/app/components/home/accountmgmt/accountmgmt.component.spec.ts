/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {RouterModule} from '@angular/router';
import {AccountmgmtComponent} from './accountmgmt.component';

describe('AccountmgmtComponent', () => {
  let fixture: ComponentFixture<AccountmgmtComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountmgmtComponent],
      imports: [RouterModule.forRoot([])]
    }).compileComponents();
    fixture = TestBed.createComponent(AccountmgmtComponent);
    fixture.detectChanges();
  });

  it('hosts the account screens', () => {
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
