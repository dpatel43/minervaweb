/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {UntypedFormControl} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {
  BreakComment, conditionText, DataQualityBreak, formatRuleValue, RuleValue, sameValue, statusName, usedValues
} from '../../../data/data-quality';
import {DataQualityService} from '../../../services/data-quality.service';

export const COMMENT_MAX_LENGTH = 2000;

export interface ValueLine {
  name: string;
  label: string;
  /** What the last run that found the break saw; null when the run didn't read it */
  atRun: string;
  now: string;
  /** The condition reads it */
  used: boolean;
  /** It is the break value */
  breakValue: boolean;
  /** Stored now differs from what the run saw */
  changed: boolean;
}

/** One break beside the list: what broke, its values then and now, and its history with a box to add a comment */
@Component({
  selector: 'app-dq-break-panel',
  templateUrl: './dq-break-panel.component.html',
  styleUrls: ['./dq-break-panel.component.css'],
  standalone: false
})
export class DqBreakPanelComponent implements OnChanges, OnDestroy {
  @Input({required: true}) item!: DataQualityBreak;
  @Input({required: true}) values: RuleValue[] = [];
  @Output() closed = new EventEmitter<void>();
  /** A comment was added: the list can update its count and last comment */
  @Output() commented = new EventEmitter<BreakComment>();
  /** Open the break's rule in the workspace's Rules section */
  @Output() editRule = new EventEmitter<number>();

  readonly commentMaxLength = COMMENT_MAX_LENGTH;
  readonly comment = new UntypedFormControl('');
  readonly statusName = statusName;

  comments: BreakComment[] = [];
  loading = false;
  saving = false;
  error: string | null = null;

  private request?: Subscription;

  constructor(private dataQualityService: DataQualityService) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    const previous: DataQualityBreak | undefined = changes['item']?.previousValue;
    if (!changes['item']) {
      return;
    }
    if (previous?.breakId !== this.item?.breakId) {
      this.comment.reset('');
      this.loadComments();
    } else if (previous?.status !== this.item?.status || previous?.updatedAt !== this.item?.updatedAt) {
      // approved, reopened or found again by a run since: its history has a new line
      this.loadComments();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  get securityLabel(): string {
    return this.item.securityId ? (this.item.securityName ?? `Security ${this.item.securityId}`) : 'Account total';
  }

  get conditionText(): string {
    return conditionText(this.item.condition, this.values);
  }

  format(name: string | null | undefined, value: number | null | undefined): string {
    return formatRuleValue(this.values, name, value);
  }

  /** Every value of the row, the ones the condition reads first */
  get valueLines(): ValueLine[] {
    const used = usedValues(this.item.condition ?? {});
    const names = [...used, ...this.values.map(v => v.name).filter(n => !used.includes(n))];
    return names.map(name => {
      const atRun = this.item.rowValues?.[name];
      const now = this.item.storedValues?.[name];
      return {
        name,
        label: this.values.find(v => v.name === name)?.label ?? name,
        atRun: this.format(name, atRun),
        now: this.format(name, now),
        used: used.includes(name),
        breakValue: name === this.item.breakValueName,
        changed: atRun !== undefined && atRun !== null && !sameValue(atRun, now)
      };
    });
  }

  /** The row is no longer stored: e.g. the account was recalculated without it */
  get notStored(): boolean {
    return !this.item.storedValues || !Object.keys(this.item.storedValues).length;
  }

  actionLabel(c: BreakComment): string {
    switch (c.action) {
      case 'APPROVE':
        return 'Approved';
      case 'REOPEN':
        return 'Reopened';
      case 'SYSTEM':
        return 'Data quality check';
      default:
        return 'Comment';
    }
  }

  loadComments(): void {
    this.request?.unsubscribe();
    if (!this.item) {
      return;
    }
    this.loading = true;
    this.request = this.dataQualityService.findComments(this.item.breakId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: comments => {
          this.comments = comments ?? [];
          this.error = null;
        },
        error: error => this.error = apiErrorMessage(error)
      });
  }

  addComment(): void {
    const text = (this.comment.value ?? '').trim();
    if (!text || this.saving) {
      return;
    }
    this.saving = true;
    this.dataQualityService.addComment(this.item.breakId, text)
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: added => {
          this.comment.reset('');
          this.comments = [...this.comments, added];
          this.commented.emit(added);
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  trackComment(index: number, c: BreakComment): number {
    return c.commentId;
  }
}
