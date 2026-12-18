/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from "@angular/router";
import {AuthenticationService} from "../../services/authentication.service";
import {UserService} from "./admin/services/user.service";
import {AccessService} from "../../services/access.service";
import {ModuleGroupVO} from "./admin/data/moduleGroupVO";
import {ModuleVO} from "./admin/data/moduleVO";
import {ColDef} from "@ag-grid-community/core";
import {AppTab, TabService} from "../../services/tabs/tab.service";
import {AssistantContextService, ScreenContext} from '../../services/ai/assistant-context.service';
import {combineLatest, Observable} from 'rxjs';
import {map} from 'rxjs/operators';
import {TraceIdService} from '../../services/trace-id.service';
import {ThemeMode, ThemeService} from '../../services/theme/theme.service';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css'],
  standalone: false
})
export class HomeComponent implements OnInit {


  rowData = [
    {make: 'Tesla', model: 'Model Y', price: 64950, electric: true},
    {make: 'Ford', model: 'F-Series', price: 33850, electric: false},
    {make: 'Toyota', model: 'Corolla', price: 29600, electric: false},
    {make: 'Mercedes', model: 'EQA', price: 48890, electric: true},
    {make: 'Fiat', model: '500', price: 15774, electric: false},
    {make: 'Nissan', model: 'Leaf', price: 28100, electric: true},
  ];

  // Define your column definitions
  colDefs: ColDef[] = [
    {field: 'make'},
    {field: 'model'},
    {field: 'price'},
    {field: 'electric'}
  ]

  loggedIn: boolean;
  /** The app-level AI assistant panel; it follows the active tab and keeps its answer while closed */
  assistantOpen = false;
  readonly assistantContext$: Observable<ScreenContext | null>;
  readonly activeTitle$: Observable<string>;
  /** The latest API call's trace id, for the footer */
  readonly traceId$: Observable<string | null>;
  moduleGroups: ModuleGroupVO[];
  /** Top-level menus: the groups with no parent group */
  menuGroups: ModuleGroupVO[] = [];
  /** Sub-menus (e.g. PMA > Setup) by parent group id */
  subGroups = new Map<number, ModuleGroupVO[]>();
  /** The sub-menu opened by click (touch/keyboard); hover opens one too */
  openSubGroup: number | null = null;
  modules: ModuleVO[] = [];
  username = '';
  /** The Change password dialog */
  passwordOpen = false;
  userInitials = '';
  readonly themeModes: ThemeMode[] = ['light', 'dark', 'system'];

  themeLabel(mode: ThemeMode): string {
    return {light: 'Light', dark: 'Dark', system: 'System'}[mode];
  }

  themeIcon(mode: ThemeMode): string {
    return {light: 'bi-sun', dark: 'bi-moon-stars', system: 'bi-circle-half'}[mode];
  }

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private authenticationService: AuthenticationService,
    private userService: UserService,
    private access: AccessService,
    public tabService: TabService,
    private assistantContexts: AssistantContextService,
    traceIds: TraceIdService,
    public theme: ThemeService
  ) {
    this.assistantContext$ = this.assistantContexts.active$;
    this.traceId$ = traceIds.latest$;
    this.activeTitle$ = combineLatest([this.tabService.tabs$, this.tabService.activeUrl$]).pipe(
      map(([tabs, url]) => tabs.find(t => t.url === url)?.title ?? ''));
    this.authenticationService.isLoggedIn.subscribe(x => this.loggedIn = x);
  }

  ngOnInit() {
    this.username = this.authenticationService.username;
    this.userInitials = this.username.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase();
    // a new sign-in: this user's permissions, not the last one's
    this.access.reset();
    this.access.load();
    this.userService.getPermittedModuleGroups().subscribe(
      (data: ModuleGroupVO[]) => {
        this.moduleGroups = data;
        this.buildMenu(data);
        //console.log(this.moduleGroups);
        for (const moduleGroupVO of this.moduleGroups) {
          for (const module of moduleGroupVO.modules) {
            this.modules.push(module);
          }
        }
        this.tabService.setKnownTitles(new Map(this.modules.map(m => [this.moduleUrl(m), m.name])));
      }
    );
  }

  /**
   * The server sends every permitted group in one flat list, sorted by sequence; a group with a
   * parentGroupID is a sub-menu of that parent. A parent the user has no modules in of its own is
   * still shown, from the copy the server sends on its sub-group.
   */
  private buildMenu(groups: ModuleGroupVO[]) {
    const top = new Map<number, ModuleGroupVO>();
    for (const group of groups) {
      if (!group.parentGroupID) {
        top.set(group.id, group);
      }
    }
    for (const group of groups) {
      if (group.parentGroupID) {
        if (!top.has(group.parentGroupID) && group.parentModuleGroup) {
          top.set(group.parentGroupID, {...group.parentModuleGroup, modules: []});
        }
        const siblings = this.subGroups.get(group.parentGroupID) ?? [];
        siblings.push(group);
        this.subGroups.set(group.parentGroupID, siblings);
      }
    }
    this.menuGroups = [...top.values()].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  }

  /** Ctrl- or Cmd-click opens another tab of the screen when it is already open */
  openModule(module: ModuleVO, event?: MouseEvent) {
    const url = this.moduleUrl(module);
    if ((event?.ctrlKey || event?.metaKey) && this.tabService.tabs.some(t => t.url === url)) {
      this.tabService.openCopy(url);
    } else {
      this.tabService.open(url, module.name);
    }
  }

  openCopy(tab: AppTab, event: Event) {
    event.stopPropagation();
    this.tabService.openCopy(tab.url);
  }

  /**
   * Absolute URL for a menu item. homeURL may be relative (e.g. "pma/field"),
   * as the menu used to be a routerLink inside this component; resolve it
   * the same way routerLink did, relative to this route (/home).
   */
  moduleUrl(module: ModuleVO): string {
    return this.router.serializeUrl(this.router.createUrlTree([module.homeURL], {relativeTo: this.route}));
  }

  closeTab(tab: AppTab, event: Event) {
    event.stopPropagation();
    this.tabService.close(tab);
  }

  trackTab(_: number, tab: AppTab) {
    return tab.url;
  }

  logout() {
    this.tabService.reset();
    this.authenticationService.logout();
    this.router.navigate(['/login']);
  }
}
