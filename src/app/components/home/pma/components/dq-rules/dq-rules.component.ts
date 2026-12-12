/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ViewChild} from '@angular/core';
import {DqRuleListComponent} from './dq-rule-list/dq-rule-list.component';

/** PMA > Setup > Data Quality Rules: the rule list, and one rule's detail in its place */
@Component({
  selector: 'app-dq-rules',
  templateUrl: './dq-rules.component.html',
  styleUrls: ['./dq-rules.component.css'],
  standalone: false
})
export class DqRulesComponent {
  @ViewChild(DqRuleListComponent) private list?: DqRuleListComponent;

  /** The open rule's id, 0 for a new one, or null while the list shows */
  editId: number | null = null;

  get detailMode(): boolean {
    return this.editId !== null;
  }

  open(ruleId: number): void {
    this.editId = ruleId;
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
