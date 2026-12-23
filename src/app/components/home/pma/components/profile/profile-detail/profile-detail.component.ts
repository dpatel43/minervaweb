/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnDestroy, OnInit, Output} from '@angular/core';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {debounceTime, distinctUntilChanged, finalize} from 'rxjs/operators';
import {FormCheck, FormValidators} from '../../../../common/form-validation/form-validation';
import {AlertService} from '../../../../../../services/alert.service';
import {
  ClassificationOption, groupLevels, LEAF_ALIAS, LevelGroup, outOfOrder, placeLevel, profileLevelLabel, PROFILE_DESCRIPTION_MAX_LENGTH, PROFILE_NAME_MAX_LENGTH, PROFILE_TYPES,
  ProfileAccount, ProfileAccountsChange, ProfileDetail, ProfileFieldOption, ProfileRow, ROOT_ALIAS
} from '../../../data/profile';
import {ProfileService} from '../../../services/profile.service';

const atLeastOne = (control: AbstractControl): ValidationErrors | null =>
  Array.isArray(control.value) && control.value.length ? null : {atLeastOne: true};

type FieldList = 'categoryFieldIds' | 'securityFieldIds';

@Component({
  selector: 'app-profile-detail',
  templateUrl: './profile-detail.component.html',
  styleUrls: ['./profile-detail.component.css'],
  standalone: false
})
export class ProfileDetailComponent implements OnInit, OnDestroy {
  /** The profile to edit; 0 starts a new one */
  @Input({required: true}) profileId!: number;
  /** Back to the list; true when anything was saved, so the list reloads */
  @Output() closed = new EventEmitter<boolean>();

  readonly nameMaxLength = PROFILE_NAME_MAX_LENGTH;
  readonly descriptionMaxLength = PROFILE_DESCRIPTION_MAX_LENGTH;
  readonly profileTypes = PROFILE_TYPES;
  readonly form: FormGroup;
  readonly check: FormCheck;
  /** The account picker; outside the form: a pick is added to the profile at once, not with the profile's Save */
  readonly accountPick = new UntypedFormControl(null, [FormValidators.picked]);
  /** Filters the account table by part of a code or name */
  readonly accountFilter = new UntypedFormControl('');
  readonly accountPageSizeOptions = [25, 50, 100];
  /** A new profile only: the profile whose accounts it gets when it is created (an id, or null for none) */
  readonly copyFrom = new UntypedFormControl(null);
  /** The profiles a new one can copy its accounts from; profiles are few, unlike accounts */
  copySources: ProfileRow[] = [];

  classifications: ClassificationOption[] = [];
  fields: ProfileFieldOption[] = [];

  /** The profile as last loaded or saved; null while a new one isn't saved yet */
  profile: ProfileDetail | null = null;
  loading = false;
  saving = false;
  /** Shown after a save, while the form has no newer edits */
  savedNote = '';

  /** One page of the profile's accounts; a profile can have a million, so they are never all loaded */
  accountRows: ProfileAccount[] = [];
  /** Accounts matching the filter */
  accountTotal = 0;
  accountPageIndex = 0;
  accountPageSize = 25;
  accountsLoading = false;
  /** An add or remove is on its way */
  accountBusy = false;
  /** What the last add or remove did */
  accountNote = '';

  private changed = false;
  private request?: Subscription;
  private accountRequest?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private profileService: ProfileService, private alerts: AlertService) {
    this.form = formBuilder.group({
      name: new UntypedFormControl('', [Validators.required, Validators.maxLength(PROFILE_NAME_MAX_LENGTH)]),
      description: new UntypedFormControl('', [Validators.required, Validators.maxLength(PROFILE_DESCRIPTION_MAX_LENGTH)]),
      profileTypeCode: new UntypedFormControl('CLASSIFICATION', [Validators.required]),
      levelIds: new UntypedFormControl([]),
      categoryFieldIds: new UntypedFormControl([], [atLeastOne]),
      securityFieldIds: new UntypedFormControl([], [atLeastOne])
    });
    this.check = new FormCheck(this.form, [
      ['maxlength', 'Too long'],
      ['atLeastOne', 'Pick at least one field']
    ]);
  }

  ngOnInit(): void {
    // a message about another profile's save doesn't apply here
    this.alerts.clear();
    this.subscriptions.add(this.profileService.findClassifications().subscribe({
      next: c => {
        this.classifications = c ?? [];
        if (!this.profile && !this.levelIds.length) {
          this.form.get('levelIds')!.setValue(this.defaultLevels());
        }
      },
      error: () => undefined
    }));
    this.subscriptions.add(this.profileService.findFields().subscribe({
      next: f => {
        this.fields = f ?? [];
        // a new profile starts with the fields the reports read
        if (!this.profile && !this.form.dirty) {
          this.form.patchValue({categoryFieldIds: this.standardFieldIds(), securityFieldIds: this.standardFieldIds()});
        }
      },
      error: () => undefined
    }));
    this.subscriptions.add(this.accountPick.valueChanges.subscribe(value => this.addAccount(value)));
    this.subscriptions.add(this.accountFilter.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
      this.accountPageIndex = 0;
      this.loadAccounts();
    }));
    if (this.profileId) {
      this.load();
    } else {
      this.show(null);
      this.loadCopySources();
    }
  }

  private loadCopySources(): void {
    this.subscriptions.add(this.profileService.findProfiles({}, {page: 0, size: 1000, sort: 'name', direction: 'asc'}).subscribe({
      next: page => this.copySources = page?.content ?? [],
      error: () => undefined
    }));
  }

  /** The picked profile to copy accounts from, if any */
  get copySource(): ProfileRow | undefined {
    const id = Number(this.copyFrom.value);
    return id ? this.copySources.find(p => p.profileId === id) : undefined;
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.accountRequest?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.profile?.profileId;
  }

  get title(): string {
    return this.profile ? this.profile.name : 'New profile';
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  /** System profiles keep their name, type, levels and fields; only their accounts change */
  get setupLocked(): boolean {
    return !!this.profile?.systemRecord;
  }

  /** Stored results are grouped by the levels, so they can't change once there are any */
  get levelsLocked(): boolean {
    return this.setupLocked || !!this.profile?.hasResults;
  }

  get typeNote(): string {
    return PROFILE_TYPES.find(t => t.code === this.form.get('profileTypeCode')!.value)?.note ?? '';
  }

  // --- levels ---

  get levelIds(): number[] {
    return this.form.get('levelIds')!.value ?? [];
  }

  /** The levels between Account and Security, in order */
  get middleLevelIds(): number[] {
    return this.levelIds.slice(1, -1);
  }

  /** Middle levels not in the profile yet */
  get addableLevels(): ClassificationOption[] {
    return this.classifications.filter(c => c.alias !== ROOT_ALIAS && c.alias !== LEAF_ALIAS && !this.levelIds.includes(c.classificationId));
  }

  /** The levels that can be added, grouped: security attributes, then each scheme's levels top first */
  get addableGroups(): LevelGroup[] {
    return groupLevels(this.addableLevels);
  }

  levelName(classificationId: number): string {
    const c = this.option(classificationId);
    return c ? profileLevelLabel(c) : String(classificationId);
  }

  /** Moving a level past another level of its scheme would put the scheme out of order (the server refuses it) */
  canMove(index: number, delta: number): boolean {
    const middle = this.middleLevelIds;
    const to = index + delta;
    if (to < 0 || to >= middle.length) {
      return false;
    }
    const [upper, lower] = delta < 0 ? [middle[index], middle[to]] : [middle[to], middle[index]];
    return !outOfOrder(this.option(upper), this.option(lower));
  }

  private option(classificationId: number): ClassificationOption | undefined {
    return this.classifications.find(o => o.classificationId === classificationId);
  }

  rootName(): string {
    return this.levelIds.length ? this.levelName(this.levelIds[0]) : 'Account';
  }

  leafName(): string {
    return this.levelIds.length ? this.levelName(this.levelIds[this.levelIds.length - 1]) : 'Security';
  }

  private defaultLevels(): number[] {
    const root = this.classifications.find(c => c.alias === ROOT_ALIAS);
    const leaf = this.classifications.find(c => c.alias === LEAF_ALIAS);
    return root && leaf ? [root.classificationId, leaf.classificationId] : [];
  }

  addLevel(value: string): void {
    const id = Number(value);
    if (!id || this.levelsLocked) {
      return;
    }
    const added = this.option(id);
    const middle = [...this.middleLevelIds];
    // a scheme's level goes above the deeper levels of its scheme already in the profile
    const at = added ? placeLevel(middle.map(m => this.option(m) ?? {classificationId: m, alias: '', name: ''}), added) : middle.length;
    middle.splice(at, 0, id);
    this.setMiddleLevels(middle);
  }

  removeLevel(index: number): void {
    const middle = [...this.middleLevelIds];
    middle.splice(index, 1);
    this.setMiddleLevels(middle);
  }

  moveLevel(index: number, delta: number): void {
    const middle = [...this.middleLevelIds];
    const to = index + delta;
    if (to < 0 || to >= middle.length) {
      return;
    }
    [middle[index], middle[to]] = [middle[to], middle[index]];
    this.setMiddleLevels(middle);
  }

  private setMiddleLevels(middle: number[]): void {
    const ends = this.levelIds.length >= 2 ? this.levelIds : this.defaultLevels();
    this.updateControl('levelIds', [ends[0], ...middle, ends[ends.length - 1]]);
  }

  // --- fields ---

  private standardFieldIds(): number[] {
    return this.fields.filter(f => f.standard && f.persisted).map(f => f.fieldId).sort((a, b) => a - b);
  }

  /** The fields a profile can pick, plus any unstored one this profile still maps, so it can be unticked */
  get shownFields(): ProfileFieldOption[] {
    return this.fields.filter(f => f.persisted || this.hasField('categoryFieldIds', f.fieldId) || this.hasField('securityFieldIds', f.fieldId));
  }

  /** Names of the unstored fields the profile still maps; it won't save until they are unticked */
  get unstoredFieldNames(): string[] {
    return this.shownFields.filter(f => !f.persisted).map(f => f.name);
  }

  /** An unstored field's box can only be unticked */
  fieldLocked(list: FieldList, f: ProfileFieldOption): boolean {
    return this.setupLocked || f.required || (!f.persisted && !this.hasField(list, f.fieldId));
  }

  hasField(list: FieldList, fieldId: number): boolean {
    return (this.form.get(list)!.value as number[]).includes(fieldId);
  }

  toggleField(list: FieldList, fieldId: number, on: boolean): void {
    const ids = (this.form.get(list)!.value as number[]).filter(id => id !== fieldId);
    this.updateControl(list, on ? [...ids, fieldId].sort((a, b) => a - b) : ids);
  }

  /** All the stored fields, or none but the required ones */
  setAllFields(list: FieldList, on: boolean): void {
    this.updateControl(list, this.fields.filter(f => f.persisted && (on || f.required)).map(f => f.fieldId).sort((a, b) => a - b));
  }

  /** Back to the fields the system profiles show */
  setStandardFields(list: FieldList): void {
    this.updateControl(list, this.standardFieldIds());
  }

  fieldCount(list: FieldList): number {
    return (this.form.get(list)!.value as number[]).length;
  }

  // --- accounts ---

  /** All the profile's accounts, whatever the filter */
  get accountCount(): number {
    return this.profile?.accountCount ?? 0;
  }

  accountLabel(account: ProfileAccount): string {
    const code = account.accountCode?.trim();
    const name = account.accountName?.trim();
    return code && name ? `${code} · ${name}` : code || name || String(account.accountId);
  }

  /** The current page of accounts, for the filter; nothing for a profile not saved yet */
  loadAccounts(): void {
    this.accountRequest?.unsubscribe();
    if (this.isNew) {
      this.accountRows = [];
      this.accountTotal = 0;
      return;
    }
    this.accountsLoading = true;
    this.accountRequest = this.profileService.findProfileAccounts(this.profile!.profileId, this.accountFilter.value ?? '',
      this.accountPageIndex, this.accountPageSize)
      .pipe(finalize(() => this.accountsLoading = false))
      .subscribe({
        next: page => {
          this.accountRows = page?.content ?? [];
          this.accountTotal = page?.totalElements ?? 0;
        },
        error: () => undefined
      });
  }

  onAccountPage(event: PageEvent): void {
    this.accountPageIndex = event.pageSize !== this.accountPageSize ? 0 : event.pageIndex;
    this.accountPageSize = event.pageSize;
    this.loadAccounts();
  }

  /** A pick from the account picker is added at once, and the picker clears for the next one */
  private addAccount(value: unknown): void {
    const picked = value as { id?: number, displayValue?: string } | null;
    if (!picked || typeof picked !== 'object' || !picked.id) {
      return;
    }
    this.accountPick.reset(null, {emitEvent: false});
    this.changeAccounts({add: [picked.id]}, `Added ${picked.displayValue ?? picked.id}`, 'Already on this profile');
  }

  removeAccount(account: ProfileAccount): void {
    // the last row of a later page: show the page before once it is gone
    if (this.accountRows.length === 1 && this.accountPageIndex > 0) {
      this.accountPageIndex--;
    }
    this.changeAccounts({remove: [account.accountId]}, `Removed ${this.accountLabel(account)}`, 'Not on this profile');
  }

  /** Account changes are saved at once (the API checks each id), then the count and the page reload */
  private changeAccounts(change: ProfileAccountsChange, done: string, unchanged: string): void {
    if (this.isNew || this.accountBusy) {
      return;
    }
    this.accountBusy = true;
    this.accountNote = '';
    this.profileService.changeProfileAccounts(this.profile!.profileId, change)
      .pipe(finalize(() => this.accountBusy = false))
      .subscribe({
        next: result => {
          this.profile = {...this.profile!, accountCount: result.accountCount};
          this.accountNote = result.added || result.removed ? done : unchanged;
          this.changed = true;
          this.loadAccounts();
        },
        // the page alert shows the API's message, e.g. an account that already has another default profile
        error: () => undefined
      });
  }

  /** Lists edited outside an input still count as edits */
  private updateControl(name: string, value: unknown): void {
    const control = this.form.get(name)!;
    control.setValue(value);
    control.markAsDirty();
    control.markAsTouched();
  }

  // --- load and save ---

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.profileService.findProfile(this.profile?.profileId || this.profileId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: profile => {
          this.show(profile);
          // e.g. "changed by someone else": no longer true once the newer version is loaded
          this.alerts.clear();
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  /** Puts a profile (or a new one, for null) into the form, with nothing left to save */
  private show(profile: ProfileDetail | null): void {
    this.profile = profile;
    this.form.reset({
      name: profile?.name ?? '',
      description: profile?.description ?? '',
      profileTypeCode: profile?.profileTypeCode ?? 'CLASSIFICATION',
      levelIds: profile?.levelIds ?? this.defaultLevels(),
      categoryFieldIds: profile?.categoryFieldIds ?? this.standardFieldIds(),
      securityFieldIds: profile?.securityFieldIds ?? this.standardFieldIds()
    });
    for (const name of ['name', 'description', 'profileTypeCode']) {
      const control = this.form.get(name)!;
      if (this.setupLocked) {
        control.disable({emitEvent: false});
      } else {
        control.enable({emitEvent: false});
      }
    }
    this.accountPick.reset(null, {emitEvent: false});
    this.check.submitted = false;
    this.loadAccounts();
  }

  /** The form as the API takes it; the loaded last-modified time goes back for the API's check */
  toDetail(): ProfileDetail {
    const v = this.form.getRawValue();
    return {
      profileId: this.profile?.profileId ?? 0,
      name: (v.name ?? '').trim(),
      description: (v.description ?? '').trim(),
      profileTypeCode: v.profileTypeCode,
      levelIds: v.levelIds ?? [],
      categoryFieldIds: v.categoryFieldIds ?? [],
      securityFieldIds: v.securityFieldIds ?? [],
      lastModifiedDate: this.profile?.lastModifiedDate ?? null
    };
  }

  save(): void {
    // the API refuses unstored fields too; the note above the field table says which to untick
    if (this.saving || !this.check.submit() || (this.unstoredFieldNames.length && !this.setupLocked)) {
      return;
    }
    this.saving = true;
    const created = this.isNew;
    const copied = created ? this.copySource : undefined;
    this.profileService.saveProfile(this.toDetail(), copied?.profileId)
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          this.show(saved);
          this.copyFrom.reset(null);
          this.changed = true;
          this.savedNote = !created ? 'Changes saved'
            : copied ? `Profile created with ${(saved.accountCount ?? 0).toLocaleString()} accounts from ${copied.name}`
              : 'Profile created';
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
    return !this.form.dirty || window.confirm('Discard your changes to this profile?');
  }
}
