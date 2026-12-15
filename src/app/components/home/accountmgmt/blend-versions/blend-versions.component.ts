/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, FormArray, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormValidators} from '../../common/form-validation/form-validation';
import {Blend, BlendVersion, REBALANCE_FREQUENCIES, WEIGHT_DECIMALS} from '../data/blend';
import {localDate} from '../data/dates';
import {numberField, parseNumber} from '../data/numbers';
import {AccountService} from '../services/account.service';
import {BlendService} from '../services/blend.service';
import {AlertService} from '../../../../services/alert.service';
import {CacheResult} from '../../../../models/cache-result';

/** Weights are compared in ten-thousandths of a percent, so 33.3333 + 33.3333 + 33.3334 is exactly 100 */
const SCALE = 10 ** WEIGHT_DECIMALS;
const HUNDRED = 100 * SCALE;

/** A picked Index, as the autocomplete holds it */
interface PickedIndex {
  id: number;
  displayValue: string;
}

/** The start dates must differ: set on the versions array */
const distinctStarts = (versions: AbstractControl): ValidationErrors | null => {
  const days = (versions as FormArray).controls.map(v => (v.get('startDate')!.value as Date | null)?.getTime()).filter(t => t != null);
  return new Set(days).size !== days.length ? {sameStart: true} : null;
};

/** An Index is listed once per version: set on a version's rows array */
const distinctIndexes = (rows: AbstractControl): ValidationErrors | null => {
  const ids = (rows as FormArray).controls.map(r => r.get('index')!.value?.id).filter(id => id != null);
  return new Set(ids).size !== ids.length ? {sameIndex: true} : null;
};

/**
 * A blended benchmark's versions, beside its account on the Account screen: how often it rebalances, and each dated
 * version's Indexes and weights, newest first. A version runs until the day before the next one starts, so only start
 * dates are entered. Once the blend has returns, its frequency and the versions up to its last return date are locked.
 * The card has its own Save, which sends the whole definition; the API's refusals show in the page alert.
 */
@Component({
  selector: 'app-blend-versions',
  templateUrl: './blend-versions.component.html',
  styleUrls: ['./blend-versions.component.css'],
  standalone: false
})
export class BlendVersionsComponent implements OnChanges, OnDestroy {
  /** The blend; 0 while the account isn't saved yet */
  @Input({required: true}) accountId!: number;

  readonly frequencies = REBALANCE_FREQUENCIES;
  readonly form = new FormGroup({
    rebalanceFrequency: new UntypedFormControl(null, [Validators.required]),
    versions: new FormArray<FormGroup>([], [distinctStarts])
  });
  /** Indexes a blend can hold: plain ones, never a blend */
  readonly findIndexes: (text: string) => Observable<CacheResult<number>[]>;

  /** As last loaded or saved; null until loaded */
  blend: Blend | null = null;
  loading = false;
  saving = false;
  submitted = false;
  savedNote = '';

  private request?: Subscription;

  constructor(private blendService: BlendService, accountService: AccountService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    this.findIndexes = text => accountService.findPlainIndexes(text, this.accountId);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['accountId']) {
      this.blend = null;
      this.versions.clear();
      if (this.accountId) {
        this.load();
      }
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  get versions(): FormArray<FormGroup> {
    return this.form.controls.versions;
  }

  rows(version: AbstractControl): FormArray<FormGroup> {
    return version.get('rows') as FormArray<FormGroup>;
  }

  get dirty(): boolean {
    return this.form.dirty;
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  get lockedThrough(): Date | null {
    return this.blend?.lockedThrough ? localDate(this.blend.lockedThrough) : null;
  }

  isLocked(version: AbstractControl): boolean {
    return !!version.get('locked')!.value;
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.savedNote = '';
    this.request = this.blendService.findBlend(this.accountId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({next: blend => this.show(blend), error: () => undefined});
  }

  /** The day before the next later version starts, from the dates as typed; null for the latest */
  endDate(version: AbstractControl): Date | null {
    const start: Date | null = version.get('startDate')!.value;
    if (!start) {
      return null;
    }
    const later = this.versions.controls.map(v => v.get('startDate')!.value as Date | null)
      .filter((d): d is Date => !!d && d.getTime() > start.getTime())
      .sort((a, b) => a.getTime() - b.getTime())[0];
    return later ? new Date(later.getFullYear(), later.getMonth(), later.getDate() - 1) : null;
  }

  /** The weights typed so far, in ten-thousandths; NaN while one isn't a number */
  private totalUnits(version: AbstractControl): number {
    return this.rows(version).controls.reduce((sum, row) => {
      const weight = parseNumber(row.get('weight')!.value);
      return sum + (weight === null ? 0 : Math.round(weight * SCALE));
    }, 0);
  }

  total(version: AbstractControl): number {
    return this.totalUnits(version) / SCALE;
  }

  totalIsRight(version: AbstractControl): boolean {
    return this.totalUnits(version) === HUNDRED;
  }

  /** A new version at the top, with the latest version's Indexes and weights to start from */
  addVersion(): void {
    const latest = [...this.versions.controls].sort((a, b) =>
      ((b.get('startDate')!.value as Date | null)?.getTime() ?? 0) - ((a.get('startDate')!.value as Date | null)?.getTime() ?? 0))[0];
    const rows = latest
      ? this.rows(latest).controls.map(r => ({index: r.get('index')!.value, weight: r.get('weight')!.value}))
      : [{index: null, weight: ''}, {index: null, weight: ''}];
    this.versions.insert(0, this.versionGroup(null, rows, false));
    this.form.markAsDirty();
  }

  removeVersion(at: number): void {
    this.versions.removeAt(at);
    this.form.markAsDirty();
  }

  addRow(version: AbstractControl): void {
    this.rows(version).push(this.rowGroup(null, ''));
    this.form.markAsDirty();
  }

  removeRow(version: AbstractControl, at: number): void {
    this.rows(version).removeAt(at);
    this.form.markAsDirty();
  }

  /** A field's message once touched or after a save was tried */
  error(control: AbstractControl | null): string | null {
    if (!control || !(control.touched || this.submitted) || !control.errors) {
      return null;
    }
    const e = control.errors;
    if (e['required']) {
      return 'Required';
    }
    if (e['matDatepickerParse']) {
      return 'Enter as MM/DD/YYYY';
    }
    if (e['notPicked']) {
      return 'Pick one from the list';
    }
    if (e['number']) {
      return 'Enter a number';
    }
    if (e['range']) {
      return 'More than 0, at most 100';
    }
    if (e['decimals']) {
      return `At most ${WEIGHT_DECIMALS} decimals`;
    }
    return null;
  }

  save(): void {
    if (this.saving || !this.blend) {
      return;
    }
    this.submitted = true;
    this.form.markAllAsTouched();
    const open = this.versions.controls.filter(v => !this.isLocked(v));
    if (this.form.invalid || open.some(v => !this.totalIsRight(v)) || !this.versions.length) {
      return;
    }
    this.saving = true;
    this.request?.unsubscribe();
    this.request = this.blendService.saveBlend(this.accountId, this.toBlend())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          // an earlier refusal no longer applies
          this.alerts.clear();
          this.show(saved);
          this.savedNote = 'Versions saved';
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  private show(blend: Blend): void {
    this.blend = blend;
    this.versions.clear({emitEvent: false});
    // newest first
    for (const version of [...blend.versions].reverse()) {
      this.versions.push(this.versionGroup(localDate(version.startDate),
        version.structure.map(s => ({
          index: {id: s.indexAccountId, displayValue: `${s.indexCode ?? s.indexAccountId} · ${s.indexName ?? ''}`},
          weight: String(Number(s.weightPct))
        })), !!version.locked), {emitEvent: false});
    }
    this.form.controls.rebalanceFrequency.setValue(blend.rebalanceFrequency ?? 'MONTHLY', {emitEvent: false});
    if (blend.lockedThrough) {
      this.form.controls.rebalanceFrequency.disable({emitEvent: false});
    } else {
      this.form.controls.rebalanceFrequency.enable({emitEvent: false});
    }
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.submitted = false;
  }

  private versionGroup(start: Date | null, rows: { index: PickedIndex | null, weight: string }[], locked: boolean): FormGroup {
    const group = new FormGroup({
      startDate: new UntypedFormControl(start, [Validators.required]),
      locked: new UntypedFormControl(locked),
      rows: new FormArray(rows.map(r => this.rowGroup(r.index, r.weight)), [distinctIndexes])
    });
    if (locked) {
      group.disable({emitEvent: false});
    }
    return group;
  }

  private rowGroup(index: PickedIndex | null, weight: string): FormGroup {
    return new FormGroup({
      index: new UntypedFormControl(index, [Validators.required, FormValidators.picked]),
      weight: new UntypedFormControl(weight, [Validators.required, numberField({above: 0, max: 100, decimals: WEIGHT_DECIMALS})])
    });
  }

  /** The whole definition, locked versions included as loaded */
  toBlend(): Blend {
    const versions: BlendVersion[] = this.versions.controls.map(v => ({
      startDate: formatDate(v.get('startDate')!.value, 'yyyy-MM-dd', this.locale),
      structure: this.rows(v).controls.map(r => ({
        indexAccountId: r.get('index')!.value.id,
        weightPct: parseNumber(r.get('weight')!.value)!
      }))
    }));
    return {
      rebalanceFrequency: this.form.controls.rebalanceFrequency.value,
      versions: versions.sort((a, b) => a.startDate.localeCompare(b.startDate)),
      version: this.blend?.version ?? null
    };
  }
}
