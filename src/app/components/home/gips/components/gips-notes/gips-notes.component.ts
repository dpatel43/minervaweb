/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AlertService} from '../../../../../services/alert.service';
import {localDate} from '../../../accountmgmt/data/dates';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {GipsNote, NOTE_MAX_LENGTH, NOTE_TOPICS, NoteSuggestion} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

const notBlank = (control: { value: unknown }) => String(control.value ?? '').trim() ? null : {required: true};

/**
 * What users write into the GIPS reports: a composite's own notes, or the firm's, which every report has. A note is never
 * changed or deleted, only ended. Logged changes of a composite that may need a note are offered above the form; they are
 * in no report until the user adds them.
 */
@Component({
  selector: 'app-gips-notes',
  templateUrl: './gips-notes.component.html',
  styleUrls: ['./gips-notes.component.css'],
  standalone: false
})
export class GipsNotesComponent implements OnChanges, OnDestroy {
  /** Null: the firm's notes */
  @Input({required: true}) compositeId!: number | null;

  readonly topics = NOTE_TOPICS;
  readonly textMaxLength = NOTE_MAX_LENGTH;
  readonly pageSizeOptions = [25, 50, 100];
  readonly form = new UntypedFormGroup({
    topic: new UntypedFormControl(null, [Validators.required]),
    text: new UntypedFormControl('', [notBlank, Validators.maxLength(NOTE_MAX_LENGTH)]),
    start: new UntypedFormControl(today(), [Validators.required]),
    end: new UntypedFormControl(null)
  }, {validators: FormValidators.dateOrder()});
  readonly check = new FormCheck(this.form);

  suggestions: NoteSuggestion[] = [];
  /** The logged change the form is filled in with, or null */
  eventId: number | null = null;
  rows: GipsNote[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 25;
  loading = false;
  loaded = false;
  /** A change is being saved */
  busy = false;
  saved = '';
  /** The note whose ending is being confirmed */
  endingId: number | null = null;

  private request?: Subscription;
  private suggestionRequest?: Subscription;
  private change?: Subscription;

  constructor(private gipsService: GipsService, private alerts: AlertService, @Inject(LOCALE_ID) private locale: string) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['compositeId']) {
      this.change?.unsubscribe();
      this.pageIndex = 0;
      this.rows = [];
      this.suggestions = [];
      this.loaded = false;
      this.saved = '';
      this.endingId = null;
      this.resetForm();
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.suggestionRequest?.unsubscribe();
    this.change?.unsubscribe();
  }

  /** The firm's notes and a composite's can be on the page together */
  get idPrefix(): string {
    return this.compositeId == null ? 'firmNote' : 'gipsNote';
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.gipsService.findNotes(this.compositeId, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.total = page?.totalElements ?? 0;
          this.loaded = true;
        },
        error: () => undefined
      });
    this.suggestionRequest?.unsubscribe();
    if (this.compositeId != null) {
      this.suggestionRequest = this.gipsService.findNoteSuggestions(this.compositeId)
        .subscribe({next: suggestions => this.suggestions = suggestions ?? [], error: () => undefined});
    }
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  /** No longer in new reports */
  isOver(note: GipsNote): boolean {
    return !!note.endedAt || (!!note.endDate && localDate(note.endDate) < today());
  }

  use(suggestion: NoteSuggestion): void {
    this.resetForm();
    this.eventId = suggestion.eventId;
    this.form.patchValue({topic: suggestion.topic, text: suggestion.text});
  }

  dismiss(suggestion: NoteSuggestion): void {
    if (!this.busy) {
      this.save(this.gipsService.dismissNoteSuggestion(this.compositeId!, suggestion.eventId), () => {
        if (this.eventId === suggestion.eventId) {
          this.resetForm();
        }
      });
    }
  }

  add(): void {
    if (this.busy || !this.check.submit()) {
      return;
    }
    const v = this.form.value;
    const iso = (date: Date) => formatDate(date, 'yyyy-MM-dd', this.locale);
    this.save(this.gipsService.addNote({
      compositeId: this.compositeId, topic: v.topic, text: v.text.trim(), startDate: iso(v.start), endDate: v.end ? iso(v.end) : null,
      eventId: this.eventId
    }), () => {
      this.saved = 'Note added';
      this.pageIndex = 0;
      this.resetForm();
    });
  }

  endNote(note: GipsNote): void {
    if (!this.busy) {
      this.save(this.gipsService.endNote(note.noteId), () => {
        this.saved = 'Note ended';
        this.endingId = null;
      });
    }
  }

  resetForm(): void {
    this.eventId = null;
    this.form.reset({topic: null, text: '', start: today(), end: null});
    this.check.submitted = false;
  }

  private save(request: Observable<unknown>, done: () => void): void {
    this.busy = true;
    this.saved = '';
    this.change = request.pipe(finalize(() => this.busy = false)).subscribe({
      next: () => {
        // an earlier refusal no longer applies
        this.alerts.clear();
        done();
        this.load();
      },
      error: () => undefined
    });
  }
}
