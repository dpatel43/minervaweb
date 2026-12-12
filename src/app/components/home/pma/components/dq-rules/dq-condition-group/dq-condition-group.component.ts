/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, Output} from '@angular/core';
import {
  comparisonProblem, EditComparison, EditGroup, EditNode, MAX_GROUP_DEPTH, newComparison, newGroup, OPERATORS, RuleValue
} from '../../../data/data-quality';

/**
 * One ALL/ANY group of a rule's condition: its comparison rows and nested groups, each nested group drawn by this
 * component again. It edits the group in place and emits changed after every edit, so the rule's form can mark itself
 * dirty and check the whole condition.
 */
@Component({
  selector: 'app-dq-condition-group',
  templateUrl: './dq-condition-group.component.html',
  styleUrls: ['./dq-condition-group.component.css'],
  standalone: false
})
export class DqConditionGroupComponent {
  @Input({required: true}) group!: EditGroup;
  @Input({required: true}) values: RuleValue[] = [];
  /** 1 for the outer group */
  @Input() depth = 1;
  /** Whether a new comparison or group can still be added (the rule's comparison limit) */
  @Input() canAddComparison = true;
  /** Mark incomplete rows: after a Save attempt */
  @Input() showErrors = false;
  @Input() disabled = false;
  /** A path for unique ids, e.g. "c" for the outer group, "c-2" for its third item's group */
  @Input() idPrefix = 'c';
  @Output() changed = new EventEmitter<void>();
  /** This nested group's remove button */
  @Output() remove = new EventEmitter<void>();

  readonly operators = OPERATORS;

  get isOuter(): boolean {
    return this.depth === 1;
  }

  get canNest(): boolean {
    return this.depth < MAX_GROUP_DEPTH;
  }

  isGroup(node: EditNode): node is EditGroup {
    return node.kind === 'group';
  }

  asComparison(node: EditNode): EditComparison {
    return node as EditComparison;
  }

  asGroup(node: EditNode): EditGroup {
    return node as EditGroup;
  }

  isPercentage(row: EditComparison): boolean {
    return !!this.values.find(v => v.name === row.value)?.percentage;
  }

  problem(row: EditComparison): string | null {
    return this.showErrors ? comparisonProblem(row, this.values) : null;
  }

  setMatch(match: 'all' | 'any'): void {
    if (this.group.match !== match) {
      this.group.match = match;
      this.changed.emit();
    }
  }

  /** AND or OR between the rows, as the match joins them */
  joinWord(index: number): string {
    return index === 0 ? '' : this.group.match === 'all' ? 'AND' : 'OR';
  }

  setValue(row: EditComparison, value: string): void {
    row.value = value;
    this.changed.emit();
  }

  setOp(row: EditComparison, op: string): void {
    row.op = op;
    this.changed.emit();
  }

  setNumber(row: EditComparison, text: string): void {
    row.number = text;
    this.changed.emit();
  }

  /** A new row starts with the value the row above uses, the usual next step ("return > 10% OR return < -10%") */
  addComparison(): void {
    const last = [...this.group.items].reverse().find(n => n.kind === 'comparison') as EditComparison | undefined;
    this.group.items.push(newComparison(last?.value ?? ''));
    this.changed.emit();
  }

  /** A nested group matches the other way to this one: inside ALL an ANY group is the usual need, and back */
  addGroup(): void {
    this.group.items.push(newGroup(this.group.match === 'all' ? 'any' : 'all'));
    this.changed.emit();
  }

  removeAt(index: number): void {
    this.group.items.splice(index, 1);
    this.changed.emit();
  }

  trackIndex(index: number): number {
    return index;
  }
}
