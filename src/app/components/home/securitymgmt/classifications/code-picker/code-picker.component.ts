/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, forwardRef, Input, OnDestroy, OnInit} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {of, Subject, Subscription} from 'rxjs';
import {catchError, debounceTime, finalize, switchMap} from 'rxjs/operators';
import {ancestorPath, ClassificationCode, CodePick, pickOf} from '../../data/classification';
import {ClassificationService} from '../../services/classification.service';

/**
 * Picks one code of a classification scheme, at any level, by searching its active codes; the form gets the pick
 * (a CodePick) or null when cleared. The picked code shows with the codes above it; a retired one is flagged.
 */
@Component({
  selector: 'app-classification-code-picker',
  templateUrl: './code-picker.component.html',
  styleUrls: ['./code-picker.component.css'],
  standalone: false,
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ClassificationCodePickerComponent), multi: true}]
})
export class ClassificationCodePickerComponent implements ControlValueAccessor, OnInit, OnDestroy {
  @Input() schemeId = 0;
  @Input() schemeName = '';
  @Input() inputId = '';

  value: CodePick | null = null;
  disabled = false;
  text = '';
  results: ClassificationCode[] = [];
  searching = false;
  searched = false;

  private readonly searches = new Subject<string>();
  private subscription?: Subscription;
  private onChange: (value: CodePick | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  constructor(private classificationService: ClassificationService) {
  }

  ngOnInit(): void {
    this.subscription = this.searches.pipe(
      debounceTime(250),
      switchMap(text => {
        if (!text) {
          return of([]);
        }
        this.searching = true;
        return this.classificationService.search(this.schemeId, text, true, 20).pipe(
          catchError(() => of([])),
          finalize(() => this.searching = false));
      })
    ).subscribe(found => {
      this.results = found ?? [];
      this.searched = !!this.text.trim();
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  /** Where the picked code sits, e.g. "45 Information Technology › 4530 …" */
  get path(): string {
    return this.value?.ancestors.length ? ancestorPath({ancestors: this.value.ancestors} as ClassificationCode) : '';
  }

  pathOf(code: ClassificationCode): string {
    return ancestorPath(code);
  }

  onText(text: string): void {
    this.text = text;
    if (!text.trim()) {
      this.results = [];
      this.searched = false;
    }
    this.searches.next(text.trim());
  }

  pick(code: ClassificationCode): void {
    this.set(pickOf(code));
  }

  clear(): void {
    this.set(null);
  }

  close(): void {
    this.text = '';
    this.results = [];
    this.searched = false;
    this.onTouched();
  }

  writeValue(value: CodePick | null): void {
    this.value = value ?? null;
  }

  registerOnChange(fn: (value: CodePick | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
  }

  private set(value: CodePick | null): void {
    this.value = value;
    this.onChange(value);
    this.close();
  }
}
