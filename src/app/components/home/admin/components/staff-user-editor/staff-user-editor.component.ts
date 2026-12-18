/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {StaffUser} from '../../data/staff-user';
import {MIN_PASSWORD_LENGTH} from '../../data/search-staff-user';
import {StaffUserService} from '../../services/staff-user.service';
import {ACL_GROUP_CACHE_NAME} from '../staff-users/staff-users.component';
import {AccessService, Actions} from '../../../../../services/access.service';

/** The form's checks, by field; empty when it can be saved */
export type StaffUserErrors = Partial<Record<'firstName' | 'username' | 'password' | 'confirm' | 'aclGroup', string>>;

export function checkStaffUser(user: StaffUser, confirm: string): StaffUserErrors {
  const errors: StaffUserErrors = {};
  if (!user.firstName?.trim()) {
    errors.firstName = 'The first name is required.';
  }
  if (!user.aclGroup?.id && user.aclGroup?.id !== 0) {
    errors.aclGroup = 'Pick an ACL group from the list.';
  }
  if (!user.staffUserId) {
    if (!user.user.username?.trim()) {
      errors.username = 'The user name is required.';
    }
    Object.assign(errors, checkPassword(user.user.password ?? '', confirm));
  }
  return errors;
}

export function checkPassword(password: string, confirm: string): StaffUserErrors {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {password: `At least ${MIN_PASSWORD_LENGTH} characters.`};
  }
  return password === confirm ? {} : {confirm: 'The two passwords differ.'};
}

/**
 * One staff user: their names, sign-in and ACL group, and whether they may sign in. A new user (id 0) also gets a user
 * name and password, set once; afterwards an admin sets a new password with Reset password.
 */
@Component({
  selector: 'app-staff-user-editor',
  templateUrl: './staff-user-editor.component.html',
  styleUrls: ['./staff-user-editor.component.css'],
  standalone: false
})
export class StaffUserEditorComponent implements OnInit {
  @Input() staffUserId = 0;
  @Output() back = new EventEmitter<void>();

  readonly aclGroupCacheName = ACL_GROUP_CACHE_NAME;
  readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  user: StaffUser | null = null;
  confirm = '';
  errors: StaffUserErrors = {};
  /** Save was pressed: show the field errors from then on */
  tried = false;
  loadError: string | null = null;
  saveError: string | null = null;
  saving = false;
  saved = false;
  private savedState = '';

  /** The Reset password panel */
  resetOpen = false;
  resetPassword = '';
  resetConfirm = '';
  resetErrors: StaffUserErrors = {};
  resetError: string | null = null;
  resetting = false;
  resetDone = false;

  constructor(private staffUserService: StaffUserService, private access: AccessService) {
  }

  /** May save: create for a new user, edit for an existing one */
  get canSave(): boolean {
    return this.access.can(this.isNew ? Actions.CREATE_STAFF_USER : Actions.EDIT_STAFF_USER);
  }

  get canReset(): boolean {
    return this.access.can(Actions.RESET_STAFF_PASSWORD);
  }

  ngOnInit(): void {
    if (!this.staffUserId) {
      this.use(new StaffUser());
      return;
    }
    this.staffUserService.findStaffUserById(this.staffUserId).subscribe({
      next: user => this.use(user),
      error: error => this.loadError = apiErrorMessage(error)
    });
  }

  get isNew(): boolean {
    return !this.user?.staffUserId;
  }

  get title(): string {
    if (!this.user || this.isNew) {
      return 'New staff user';
    }
    return [this.user.firstName, this.user.middleName, this.user.lastName].filter(name => !!name).join(' ');
  }

  get dirty(): boolean {
    return !!this.user && this.state() !== this.savedState;
  }

  changed(): void {
    this.saved = false;
    if (this.tried && this.user) {
      this.errors = checkStaffUser(this.user, this.confirm);
    }
  }

  save(): void {
    if (!this.user) {
      return;
    }
    this.tried = true;
    this.errors = checkStaffUser(this.user, this.confirm);
    if (Object.keys(this.errors).length) {
      return;
    }
    this.saving = true;
    this.saveError = null;
    this.staffUserService.postStaffUser(this.user).pipe(finalize(() => this.saving = false)).subscribe({
      next: user => {
        this.use(user);
        this.saved = true;
      },
      error: error => this.saveError = apiErrorMessage(error)
    });
  }

  discard(): void {
    if (this.savedState) {
      this.use(JSON.parse(this.savedState));
    }
  }

  goBack(): void {
    if (this.dirty && !confirm('Leave without saving your changes?')) {
      return;
    }
    this.back.emit();
  }

  toggleReset(): void {
    this.resetOpen = !this.resetOpen;
    this.resetPassword = '';
    this.resetConfirm = '';
    this.resetErrors = {};
    this.resetError = null;
    this.resetDone = false;
  }

  setPassword(): void {
    if (!this.user?.staffUserId) {
      return;
    }
    this.resetErrors = checkPassword(this.resetPassword, this.resetConfirm);
    if (Object.keys(this.resetErrors).length) {
      return;
    }
    this.resetting = true;
    this.resetError = null;
    this.staffUserService.resetPassword(this.user.staffUserId, this.resetPassword).pipe(finalize(() => this.resetting = false)).subscribe({
      next: () => {
        this.resetDone = true;
        this.resetPassword = '';
        this.resetConfirm = '';
      },
      error: error => this.resetError = apiErrorMessage(error)
    });
  }

  private use(user: StaffUser): void {
    // the server never sends a password, and leaves out a middle name it doesn't have
    user.user = {userId: user.user?.userId ?? 0, username: user.user?.username ?? '', password: ''};
    user.middleName = user.middleName ?? '';
    user.lastName = user.lastName ?? '';
    this.user = user;
    this.confirm = '';
    this.tried = false;
    this.errors = {};
    this.saveError = null;
    this.savedState = this.state();
  }

  private state(): string {
    return JSON.stringify(this.user);
  }
}
