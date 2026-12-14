/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, LOCALE_ID, OnDestroy, OnInit, Output} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AlertService} from '../../../../../services/alert.service';
import {apiErrorMessage} from '../../../../../services/api-error';
import {localDate} from '../../../accountmgmt/data/dates';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {FirmAssets, GipsFirm, REASON_MAX_LENGTH} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {JobFollower} from '../../services/job-follower';

const notBlank = (control: AbstractControl) => String(control.value ?? '').trim() ? null : {required: true};

/** The other date of the verified period: both or neither */
const withOther = (other: string) => (control: AbstractControl) =>
  !control.value && control.parent?.get(other)?.value ? {required: true} : null;

/**
 * The firm every composite belongs to: how its GIPS reports describe it, and its total assets at each year end. The
 * totals need the firm to be saved first.
 */
@Component({
  selector: 'app-gips-firm',
  templateUrl: './gips-firm.component.html',
  styleUrls: ['./gips-firm.component.css'],
  standalone: false
})
export class GipsFirmComponent implements OnInit, OnDestroy {
  /** Totals may have changed, which the yearly returns show too */
  @Output() calculated = new EventEmitter<void>();

  readonly maxLengths = {name: 100, definition: 2000, complianceStatement: 4000, trademarkText: 1000};
  readonly reasonMaxLength = REASON_MAX_LENGTH;
  readonly today = today();
  /** 31 December of the last year that is over */
  readonly lastYearEnd = new Date(today().getFullYear() - 1, 11, 31);

  readonly form = new UntypedFormGroup({
    name: new UntypedFormControl('', [notBlank, Validators.maxLength(this.maxLengths.name)]),
    definition: new UntypedFormControl('', [notBlank, Validators.maxLength(this.maxLengths.definition)]),
    complianceStatement: new UntypedFormControl('', [Validators.maxLength(this.maxLengths.complianceStatement)]),
    trademarkText: new UntypedFormControl('', [Validators.maxLength(this.maxLengths.trademarkText)]),
    // the verified period
    start: new UntypedFormControl(null, [withOther('end')]),
    end: new UntypedFormControl(null, [withOther('start'), FormValidators.notFuture])
  }, {validators: FormValidators.dateOrder()});
  readonly check = new FormCheck(this.form, [['maxlength', 'Too long']]);

  readonly jobForm = new UntypedFormGroup({
    start: new UntypedFormControl(new Date(this.lastYearEnd.getFullYear(), 0, 1), [Validators.required]),
    end: new UntypedFormControl(this.lastYearEnd, [Validators.required]),
    reason: new UntypedFormControl('', [Validators.maxLength(REASON_MAX_LENGTH)])
  }, {validators: FormValidators.dateOrder()});
  readonly jobCheck = new FormCheck(this.jobForm, [['matDatepickerMax', 'This year isn\'t over']]);
  readonly follower: JobFollower;

  /** The firm as last loaded or saved; null until it is loaded */
  firm: GipsFirm | null = null;
  loading = false;
  saving = false;
  savedNote = '';
  submitting = false;
  assets: FirmAssets[] = [];
  assetsLoaded = false;
  /** The year end whose earlier versions show, or null */
  openYear: string | null = null;
  versions: FirmAssets[] = [];

  private readonly subscriptions = new Subscription();
  private versionRequest?: Subscription;

  constructor(private gipsService: GipsService, private alerts: AlertService, @Inject(LOCALE_ID) private locale: string) {
    this.follower = new JobFollower(gipsService, () => this.gipsService.recentFirmJobs(), () => {
      this.loadAssets();
      this.calculated.emit();
    });
    // each date decides whether the other one is needed
    for (const [field, other] of [['start', 'end'], ['end', 'start']]) {
      this.subscriptions.add(this.form.get(field)!.valueChanges.subscribe(() => this.form.get(other)!.updateValueAndValidity({emitEvent: false})));
    }
  }

  ngOnInit(): void {
    this.load();
    this.loadAssets();
    this.follower.refresh();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.versionRequest?.unsubscribe();
    this.follower.stop();
  }

  get isNew(): boolean {
    return !!this.firm && this.firm.version == null;
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  get canRun(): boolean {
    return !!this.firm && !this.isNew && !this.submitting && !this.follower.anyActive;
  }

  load(): void {
    this.loading = true;
    this.savedNote = '';
    this.subscriptions.add(this.gipsService.findFirm().pipe(finalize(() => this.loading = false))
      .subscribe({next: firm => this.show(firm), error: () => undefined}));
  }

  save(): void {
    if (this.saving || !this.firm || !this.check.submit()) {
      return;
    }
    const v = this.form.value;
    const text = (value: string | null) => value?.trim() || null;
    this.saving = true;
    this.subscriptions.add(this.gipsService.saveFirm({
      name: text(v.name), definition: text(v.definition), complianceStatement: text(v.complianceStatement),
      trademarkText: text(v.trademarkText), verifiedFrom: this.iso(v.start), verifiedTo: this.iso(v.end), version: this.firm.version ?? null
    }).pipe(finalize(() => this.saving = false)).subscribe({
      next: saved => {
        // an earlier refusal no longer applies
        this.alerts.clear();
        this.show(saved);
        this.savedNote = 'Firm saved';
      },
      // the page alert shows the API's message
      error: () => undefined
    }));
  }

  run(): void {
    if (!this.canRun || !this.jobCheck.submit()) {
      return;
    }
    const v = this.jobForm.value;
    this.submitting = true;
    this.follower.actionError = '';
    this.subscriptions.add(this.gipsService.submitFirmAssetsJob({startDate: this.iso(v.start)!, endDate: this.iso(v.end)!, reason: v.reason?.trim() || null})
      .pipe(finalize(() => this.submitting = false))
      .subscribe({
        next: job => {
          this.jobForm.patchValue({reason: ''});
          this.follower.add(job);
        },
        error: error => this.follower.actionError = apiErrorMessage(error)
      }));
  }

  toggleVersions(row: FirmAssets): void {
    this.versionRequest?.unsubscribe();
    this.versions = [];
    this.openYear = this.openYear === row.asOfDate ? null : row.asOfDate;
    if (this.openYear) {
      this.versionRequest = this.gipsService.findFirmAssetsVersions(row.asOfDate)
        .subscribe({next: versions => this.versions = (versions ?? []).filter(v => v.supersededAt), error: () => undefined});
    }
  }

  private loadAssets(): void {
    this.openYear = null;
    this.subscriptions.add(this.gipsService.findFirmAssets().subscribe({
      // the latest year first
      next: assets => {
        this.assets = [...(assets ?? [])].reverse();
        this.assetsLoaded = true;
      },
      error: () => undefined
    }));
  }

  private show(firm: GipsFirm): void {
    this.firm = firm;
    this.form.reset({
      name: firm.name ?? '', definition: firm.definition ?? '', complianceStatement: firm.complianceStatement ?? '',
      trademarkText: firm.trademarkText ?? '', start: firm.verifiedFrom ? localDate(firm.verifiedFrom) : null,
      end: firm.verifiedTo ? localDate(firm.verifiedTo) : null
    });
    this.check.submitted = false;
  }

  private iso(date: Date | null): string | null {
    return date ? formatDate(date, 'yyyy-MM-dd', this.locale) : null;
  }
}
