/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {forkJoin, of} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../../services/access.service';
import {
  CODE_MAX, codeProblem, DESCRIPTION_MAX, NAME_MAX, newTransactionType, normalizeCode, TransactionType, TransactionTypeOption,
  TransactionTypeOptions
} from '../../../data/transaction-type';
import {TransactionTypeService} from '../../../services/transaction-type.service';

/**
 * One transaction type. Its code is typed once. Its role (picked from what the calculations know) and sign say how
 * returns treat it: they lock once a stored transaction has the type, since changing them would change past returns.
 * A shipped type, or any type for a user whose ACL group may not edit them, shows read-only.
 */
@Component({
  selector: 'app-transaction-type-editor',
  templateUrl: './transaction-type-editor.component.html',
  styleUrls: ['./transaction-type-editor.component.css'],
  standalone: false
})
export class TransactionTypeEditorComponent implements OnInit {
  /** The type to open; '' starts a new one */
  @Input() code = '';
  @Output() back = new EventEmitter<void>();

  readonly codeMax = CODE_MAX;
  readonly nameMax = NAME_MAX;
  readonly descriptionMax = DESCRIPTION_MAX;

  /** The type as edited; null until loaded */
  type: TransactionType | null = null;
  options: TransactionTypeOptions = {roles: [], categories: []};
  loading = false;
  saving = false;
  dirty = false;
  saved = false;
  /** A save was tried, so the field problems show */
  submitted = false;
  loadError: string | null = null;
  saveError: string | null = null;
  /** The last save was refused because someone else saved first: offer to load theirs */
  staleVersion = false;

  constructor(private typeService: TransactionTypeService, private access: AccessService) {
  }

  ngOnInit(): void {
    this.load();
  }

  get isNew(): boolean {
    return !this.type?.version && this.type?.version !== 0;
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_TRANSACTION_TYPES);
  }

  /** Nothing can change: shipped, or the user may not edit types */
  get readOnly(): boolean {
    return !this.type || this.type.system || !this.canEdit;
  }

  /** Role and sign can't change: read-only, or stored transactions have the type */
  get calculationLocked(): boolean {
    return this.readOnly || (!!this.type?.inUse && !this.isNew);
  }

  get title(): string {
    return this.isNew ? 'New transaction type' : `${this.type?.code} · ${this.type?.name}`;
  }

  get codeError(): string | null {
    return this.submitted && this.isNew && this.type ? codeProblem(this.type.code) : null;
  }

  get nameError(): string | null {
    return this.submitted && this.type && !this.type.name.trim() ? 'Required' : null;
  }

  get role(): TransactionTypeOption | undefined {
    return this.options.roles.find(r => r.code === this.type?.calcRole);
  }

  get category(): TransactionTypeOption | undefined {
    return this.options.categories.find(c => c.code === this.type?.category);
  }

  /** What the sign does, for the chosen role */
  get signNote(): string {
    if (!this.type) {
      return '';
    }
    return this.type.sign < 0
      ? 'Counted as minus the amount, whichever sign the source sends: e.g. a withholding tax lowers income.'
      : 'Counted as the amount stored.';
  }

  changed(): void {
    this.dirty = true;
    this.saved = false;
  }

  load(): void {
    this.loading = true;
    this.loadError = null;
    this.saveError = null;
    this.staleVersion = false;
    forkJoin({
      options: this.typeService.options(),
      type: this.code ? this.typeService.findType(this.code) : of(newTransactionType())
    })
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: ({options, type}) => {
          this.options = options ?? {roles: [], categories: []};
          this.type = {...type};
          this.dirty = false;
          this.submitted = false;
        },
        error: error => this.loadError = apiErrorMessage(error)
      });
  }

  save(): void {
    if (!this.type || this.readOnly || this.saving) {
      return;
    }
    this.submitted = true;
    if (this.codeError || this.nameError) {
      return;
    }
    const isNew = this.isNew;
    const body: TransactionType = {
      ...this.type,
      code: isNew ? normalizeCode(this.type.code) : this.type.code,
      name: this.type.name.trim(),
      description: (this.type.description ?? '').trim() || null
    };
    this.saving = true;
    this.saveError = null;
    this.staleVersion = false;
    this.typeService.save(body, isNew)
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          this.type = {...saved};
          this.code = saved.code;
          this.dirty = false;
          this.saved = true;
          this.submitted = false;
        },
        error: error => {
          this.saveError = apiErrorMessage(error);
          this.staleVersion = (error as { status?: number })?.status === 409 && /someone else/i.test(this.saveError ?? '');
        }
      });
  }

  /** Back to the type as stored; for a new one, to an empty form */
  discard(): void {
    if (!this.dirty || confirm('Discard your changes?')) {
      this.load();
    }
  }

  goBack(): void {
    if (this.dirty && !confirm('Leave without saving your changes?')) {
      return;
    }
    this.back.emit();
  }
}
