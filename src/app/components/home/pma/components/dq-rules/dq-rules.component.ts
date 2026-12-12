/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Output, ViewChild} from '@angular/core';
import {DataQualityRule} from '../../data/data-quality';
import {DqRuleDetailComponent} from './dq-rule-detail/dq-rule-detail.component';
import {DqRuleListComponent} from './dq-rule-list/dq-rule-list.component';

/** The Data Quality workspace's Rules section: the rule list, and one rule's detail in its place */
@Component({
  selector: 'app-dq-rules',
  templateUrl: './dq-rules.component.html',
  styleUrls: ['./dq-rules.component.css'],
  standalone: false
})
export class DqRulesComponent {
  @ViewChild(DqRuleListComponent) private list?: DqRuleListComponent;
  @ViewChild(DqRuleDetailComponent) private detail?: DqRuleDetailComponent;
  /** A saved rule's Show breaks */
  @Output() showBreaks = new EventEmitter<DataQualityRule>();

  /** The open rule's id, 0 for a new one, or null while the list shows */
  editId: number | null = null;

  get detailMode(): boolean {
    return this.editId !== null;
  }

  /** One element while a detail shows, so a different rule gets a new detail (it loads its rule once) */
  get detailIds(): number[] {
    return this.editId === null ? [] : [this.editId];
  }

  open(ruleId: number): void {
    this.editId = ruleId;
  }

  /**
   * A link from elsewhere in the workspace asks for a rule. Another rule with unsaved changes stays open, so nothing
   * typed is lost; false then.
   */
  openFromLink(ruleId: number): boolean {
    if (this.editId !== null && this.editId !== ruleId && this.detail?.form.dirty) {
      return false;
    }
    this.editId = ruleId;
    return true;
  }

  createNew(): void {
    this.editId = 0;
  }

  /** Back from the detail; a save may have added or changed a row */
  onClosed(changed: boolean): void {
    this.editId = null;
    if (changed) {
      this.list?.load();
    }
  }
}
