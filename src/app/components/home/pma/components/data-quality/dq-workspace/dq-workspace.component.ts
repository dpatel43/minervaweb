/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ChangeDetectorRef, Component, ViewChild} from '@angular/core';
import {DataQualityRule} from '../../../data/data-quality';
import {DqRulesComponent} from '../../dq-rules/dq-rules.component';
import {DataQualityComponent} from '../data-quality.component';

export type DqSection = 'overview' | 'rules';

export interface DqSectionLink {
  section: DqSection;
  name: string;
  icon: string;
  title: string;
}

export const DQ_SECTIONS: DqSectionLink[] = [
  {section: 'overview', name: 'Overview', icon: 'bi-speedometer2', title: 'Breaks, checks and their review'},
  {section: 'rules', name: 'Rules', icon: 'bi-sliders', title: 'The rules the checks apply'}
];

export const RAIL_COLLAPSED_KEY = 'dqWorkspace.railCollapsed';

/**
 * PMA > Data Quality: one workspace (one tab, one menu item to grant) with a left rail of sections. Each section is
 * created once and kept while another shows, so the Overview keeps its date, filters and drill-down.
 */
@Component({
  selector: 'app-dq-workspace',
  templateUrl: './dq-workspace.component.html',
  styleUrls: ['./dq-workspace.component.css'],
  standalone: false
})
export class DqWorkspaceComponent {
  @ViewChild(DataQualityComponent) private overview?: DataQualityComponent;
  @ViewChild(DqRulesComponent) private rules?: DqRulesComponent;

  readonly sections = DQ_SECTIONS;
  section: DqSection = 'overview';
  /** Rules is created on its first visit */
  rulesOpened = false;
  railCollapsed = readCollapsed();
  /** Shown over the Rules section when a link couldn't open its rule */
  rulesNote = '';

  constructor(private changes: ChangeDetectorRef) {
  }

  show(section: DqSection): void {
    if (section === this.section) {
      return;
    }
    // rules may have been added, renamed or switched off meanwhile
    if (section === 'overview' && this.rulesOpened) {
      this.overview?.loadSummary();
    }
    this.rulesNote = '';
    this.rulesOpened ||= section === 'rules';
    this.section = section;
  }

  toggleRail(): void {
    this.railCollapsed = !this.railCollapsed;
    try {
      localStorage.setItem(RAIL_COLLAPSED_KEY, String(this.railCollapsed));
    } catch {
      // private mode: the choice lasts for this page only
    }
  }

  /** An Overview edit link: open the rule in Rules (created now if it wasn't yet) */
  editRule(ruleId: number): void {
    this.show('rules');
    // the section may be created by this change: draw it now, so it is there to ask
    this.changes.detectChanges();
    if (this.rules && !this.rules.openFromLink(ruleId)) {
      this.rulesNote = 'Save or discard the changes to this rule first, then open the other one again.';
    }
  }

  /** A rule's Show breaks: the Overview filtered by it */
  showBreaks(rule: DataQualityRule): void {
    this.show('overview');
    this.overview?.showRule(rule.ruleId, rule.frequency);
  }
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(RAIL_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}
