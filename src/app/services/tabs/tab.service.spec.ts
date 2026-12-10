/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {NavigationEnd} from '@angular/router';
import {Subject} from 'rxjs';
import {TabHandleStore} from './tab-handle-store';
import {TabService} from './tab.service';

describe('TabService copies', () => {
  const HISTORY = '/home/pma/pma-history';
  let events: Subject<unknown>;
  let router: { events: Subject<unknown>; navigateByUrl: jasmine.Spy };
  let service: TabService;

  const navigated = (url: string) => events.next(new NavigationEnd(1, url, url));

  beforeEach(() => {
    events = new Subject();
    router = {
      events,
      navigateByUrl: jasmine.createSpy('navigateByUrl').and.callFake((url: string) => {
        navigated(url);
        return Promise.resolve(true);
      })
    };
    service = new TabService(router as any, new TabHandleStore());
    service.setKnownTitles(new Map([[HISTORY, 'Performance History']]));
  });

  it('opens a numbered tab of its own for the same screen', () => {
    service.open(HISTORY, 'Performance History');
    service.open(HISTORY, 'Performance History');
    service.openCopy(HISTORY);

    expect(service.tabs.map(t => t.url)).toEqual(['/home', HISTORY, HISTORY + ';copy=2']);
    expect(service.tabs[2].title).toBe('Performance History (2)');
    expect(router.navigateByUrl).toHaveBeenCalledWith(HISTORY + ';copy=2');
  });

  it('takes the lowest number not open, also when copying a copy', () => {
    service.open(HISTORY, 'Performance History');
    service.openCopy(HISTORY);
    service.openCopy(HISTORY + ';copy=2');
    service.close(service.tabs.find(t => t.url === HISTORY + ';copy=2')!);
    service.openCopy(HISTORY);

    expect(service.tabs.map(t => t.title)).toEqual(['Main', 'Performance History', 'Performance History (3)',
      'Performance History (2)']);
  });

  it('names a copy reached by URL from the menu title', () => {
    navigated(HISTORY + ';copy=4');

    expect(service.tabs[1]).toEqual(jasmine.objectContaining({url: HISTORY + ';copy=4', title: 'Performance History (4)',
      copyable: true}));
  });

  it('only switches to Field, which can have one tab', () => {
    service.open('/home/pma/field', 'Field');
    service.openCopy('/home/pma/field');

    expect(service.tabs.map(t => t.url)).toEqual(['/home', '/home/pma/field']);
    expect(service.tabs[1].copyable).toBeFalse();
  });
});
