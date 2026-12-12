/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {forkJoin, of, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck} from '../../../../common/form-validation/form-validation';
import {AlertService} from '../../../../../../services/alert.service';
import {
  conditionProblem, conditionText, countComparisons, DataQualityRule, EditGroup, MAX_COMPARISONS, RULE_DESCRIPTION_MAX_LENGTH,
  RULE_FREQUENCIES, RULE_LEVELS, RULE_NAME_MAX_LENGTH, RuleValue, toApi, toEditable, usedValues, valueLabel
} from '../../../data/data-quality';
import {ProfileRow} from '../../../data/profile';
import {DataQualityRuleService} from '../../../services/data-quality-rule.service';
import {ProfileService} from '../../../services/profile.service';
import {ALL_FUNDS} from '../dq-rule-list/dq-rule-list.component';

@Component({
  selector: 'app-dq-rule-detail',
  templateUrl: './dq-rule-detail.component.html',
  styleUrls: ['./dq-rule-detail.component.css'],
  standalone: false
})
export class DqRuleDetailComponent implements OnInit, OnDestroy {
  /** The rule to edit; 0 starts a new one */
  @Input({required: true}) ruleId!: number;
  /** Back to the list; true when anything was saved, so the list reloads */
  @Output() closed = new EventEmitter<boolean>();
  /** Show this saved rule's breaks in the workspace's Overview */
  @Output() showBreaks = new EventEmitter<DataQualityRule>();

  readonly nameMaxLength = RULE_NAME_MAX_LENGTH;
  readonly descriptionMaxLength = RULE_DESCRIPTION_MAX_LENGTH;
  readonly maxComparisons = MAX_COMPARISONS;
  readonly levels = RULE_LEVELS;
  readonly frequencies = RULE_FREQUENCIES;
  readonly allFunds = ALL_FUNDS;
  readonly form: FormGroup;
  readonly check: FormCheck;

  /** The values a condition can compare; nothing can be edited or saved until they are here */
  values: RuleValue[] = [];
  valuesLoaded = false;
  /** The profiles a rule can take its accounts from; profiles are few, unlike accounts */
  profiles: ProfileRow[] = [];

  /** The rule as last loaded or saved; null while a new one isn't saved yet */
  rule: DataQualityRule | null = null;
  /** The condition being edited; the form's condition control holds the same object */
  condition: EditGroup = toEditable(null, []);
  loading = false;
  saving = false;
  /** Shown after a save, while the form has no newer edits */
  savedNote = '';

  private changed = false;
  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private ruleService: DataQualityRuleService, private profileService: ProfileService,
              private alerts: AlertService) {
    this.form = formBuilder.group({
      name: new UntypedFormControl('', [Validators.required, Validators.maxLength(RULE_NAME_MAX_LENGTH)]),
      description: new UntypedFormControl('', [Validators.maxLength(RULE_DESCRIPTION_MAX_LENGTH)]),
      level: new UntypedFormControl('SECURITY', [Validators.required]),
      frequency: new UntypedFormControl('DAILY', [Validators.required]),
      profileId: new UntypedFormControl(null),
      excludeCash: new UntypedFormControl(true),
      condition: new UntypedFormControl(this.condition, [this.conditionValidator]),
      breakValue: new UntypedFormControl(null, [Validators.required]),
      active: new UntypedFormControl(true)
    });
    this.check = new FormCheck(this.form, [['maxlength', 'Too long']]);
  }

  /** The builder edits the condition in place, so the check reads it on every run */
  private readonly conditionValidator = (control: AbstractControl): ValidationErrors | null =>
    control.value && conditionProblem(control.value as EditGroup, this.values ?? []) ? {condition: true} : null;

  ngOnInit(): void {
    // a message about another rule's save doesn't apply here
    this.alerts.clear();
    this.subscriptions.add(this.profileService.findProfiles({}, {page: 0, size: 1000, sort: 'name', direction: 'asc'}).subscribe({
      next: page => this.profiles = page?.content ?? [],
      error: () => undefined
    }));
    this.subscriptions.add(this.form.get('level')!.valueChanges.subscribe(() => this.syncExcludeCash()));
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.rule?.ruleId;
  }

  get title(): string {
    return this.rule ? this.rule.name : 'New rule';
  }

  get canSave(): boolean {
    return this.form.dirty && this.valuesLoaded && !this.saving && !this.loading;
  }

  get levelNote(): string {
    return RULE_LEVELS.find(l => l.code === this.form.get('level')!.value)?.note ?? '';
  }

  get frequencyNote(): string {
    return RULE_FREQUENCIES.find(f => f.code === this.form.get('frequency')!.value)?.note ?? '';
  }

  get isSecurityLevel(): boolean {
    return this.form.get('level')!.value === 'SECURITY';
  }

  /** A loaded rule's profile that the list doesn't have (more than 1000 profiles), so the select can still show it */
  get missingProfile(): { profileId: number, name: string } | null {
    const id = this.rule?.profileId;
    return id && !this.profiles.some(p => p.profileId === id) ? {profileId: id, name: this.rule?.profileName ?? `Profile ${id}`} : null;
  }

  // --- condition ---

  get comparisonCount(): number {
    return countComparisons(this.condition);
  }

  get canAddComparison(): boolean {
    return this.comparisonCount < MAX_COMPARISONS;
  }

  /** The condition in one line, as the list shows it */
  get preview(): string {
    return conditionText(this.condition, this.values);
  }

  /** Shown under the builder once the user tried to save */
  get conditionError(): string | null {
    return this.check.submitted ? conditionProblem(this.condition, this.values) : null;
  }

  /** The values the condition uses: the break value is one of them */
  get breakValueOptions(): RuleValue[] {
    return usedValues(this.condition).map(name => this.values.find(v => v.name === name) ?? {name, label: name, percentage: false});
  }

  /** Only once the condition uses a value: until then the condition's own error says what is missing */
  get breakValueError(): string | null {
    return this.breakValueOptions.length ? this.check.error('breakValue') : null;
  }

  get breakValueLabel(): string {
    return valueLabel(this.values, this.form.get('breakValue')!.value);
  }

  onConditionChanged(): void {
    const control = this.form.get('condition')!;
    control.markAsDirty();
    control.updateValueAndValidity();
    this.syncBreakValue();
  }

  /** Keeps the break value one the condition uses: the first one, unless the user picked another that is still used */
  private syncBreakValue(): void {
    const control = this.form.get('breakValue')!;
    const used = usedValues(this.condition);
    if (!used.includes(control.value)) {
      const first = used[0] ?? null;
      if (control.value !== first) {
        control.setValue(first);
        control.markAsDirty();
      }
    }
  }

  /** Exclude cash means something only when each security is a row */
  private syncExcludeCash(): void {
    const control = this.form.get('excludeCash')!;
    if (this.isSecurityLevel) {
      control.enable({emitEvent: false});
    } else {
      control.disable({emitEvent: false});
    }
  }

  // --- load and save ---

  /** The values first (the numbers are shown in % by them), then the rule */
  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    const id = this.rule?.ruleId || this.ruleId;
    this.request = forkJoin({
      values: this.valuesLoaded ? of(this.values) : this.ruleService.findValues(),
      rule: id ? this.ruleService.findRule(id) : of(null)
    })
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: ({values, rule}) => {
          this.values = values ?? [];
          this.valuesLoaded = true;
          this.show(rule);
          if (rule) {
            // e.g. "changed by someone else": no longer true once the newer version is loaded
            this.alerts.clear();
          }
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  /** Puts a rule (or a new one, for null) into the form, with nothing left to save */
  private show(rule: DataQualityRule | null): void {
    this.rule = rule;
    this.condition = toEditable(rule?.condition, this.values);
    this.form.reset({
      name: rule?.name ?? '',
      description: rule?.description ?? '',
      level: rule?.level ?? 'SECURITY',
      frequency: rule?.frequency ?? 'DAILY',
      profileId: rule?.profileId ?? null,
      excludeCash: rule ? rule.excludeCash : true,
      condition: this.condition,
      breakValue: rule?.breakValue ?? null,
      active: rule ? rule.active : true
    });
    this.syncExcludeCash();
    this.check.submitted = false;
  }

  /** The form as the API takes it; the loaded version goes back for the API's check */
  toRule(): DataQualityRule {
    const v = this.form.getRawValue();
    const level = v.level;
    return {
      ruleId: this.rule?.ruleId ?? null,
      name: (v.name ?? '').trim(),
      description: (v.description ?? '').trim() || null,
      level,
      frequency: v.frequency,
      profileId: v.profileId ? Number(v.profileId) : null,
      excludeCash: level === 'SECURITY' && !!v.excludeCash,
      condition: toApi(this.condition, this.values),
      breakValue: v.breakValue,
      active: !!v.active,
      version: this.rule?.version ?? null
    };
  }

  save(): void {
    if (this.saving || !this.valuesLoaded || !this.check.submit()) {
      return;
    }
    this.saving = true;
    const created = this.isNew;
    this.ruleService.saveRule(this.toRule())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          this.show(saved);
          this.changed = true;
          this.savedNote = created ? 'Rule created' : 'Changes saved';
        },
        // the page alert shows the API's message, e.g. a name that is taken or a newer save by someone else
        error: () => undefined
      });
  }

  reload(): void {
    if (this.confirmDiscard()) {
      this.savedNote = '';
      this.load();
    }
  }

  back(): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.closed.emit(this.changed);
    }
  }

  private confirmDiscard(): boolean {
    return !this.form.dirty || window.confirm('Discard your changes to this rule?');
  }
}
