/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {TabService} from './tabs/tab.service';
import {IborKind} from '../components/home/ibor/data/ibor';

/** The IBOR Workspace tab (menu module ibor/workspace) */
export const IBOR_WORKSPACE_URL = '/home/ibor/workspace';
export const IBOR_WORKSPACE_TITLE = 'IBOR Workspace';

/** A search another screen opens IBOR Workspace with: its filter bar plus, optionally, a security */
export interface IborLink {
  accountId: number;
  /** Shown in the Account box */
  accountName?: string;
  /** yyyy-MM-dd, inclusive */
  startDate: string;
  endDate: string;
  /** Put in the grids' security filter (it matches a security id exactly) */
  securityId?: number;
  /** The workspace tab to show; left out, the tab shown stays */
  tab?: IborKind;
}

/**
 * Hands a search to IBOR Workspace: open() stores it and opens (or switches to) the workspace tab, which takes
 * it and retrieves. A pending link is kept until taken, so a tab that is created by the navigation still gets it;
 * a tab that is already open gets it straight away. A tab URL can't carry it: tabs are keyed by path only.
 */
@Injectable({
  providedIn: 'root'
})
export class IborLinkService {

  private readonly pending = new BehaviorSubject<IborLink | null>(null);

  constructor(private tabService: TabService) {
  }

  get pending$(): Observable<IborLink | null> {
    return this.pending.asObservable();
  }

  open(link: IborLink) {
    this.pending.next(link);
    this.tabService.open(IBOR_WORKSPACE_URL, IBOR_WORKSPACE_TITLE);
  }

  /** Called by the workspace once it applied the link, so it isn't applied again */
  taken() {
    this.pending.next(null);
  }
}
