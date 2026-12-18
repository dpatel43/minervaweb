/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {AfterViewInit, Component, ElementRef, EventEmitter, Output, ViewChild} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../services/api-error';
import {UserService} from '../admin/services/user.service';
import {MIN_PASSWORD_LENGTH} from '../admin/data/search-staff-user';

/** The signed-in user's own new password, from the header's user menu; their current one is asked first */
@Component({
  selector: 'app-change-password',
  templateUrl: './change-password.component.html',
  styleUrls: ['./change-password.component.css'],
  standalone: false
})
export class ChangePasswordComponent implements AfterViewInit {
  @Output() closed = new EventEmitter<void>();
  @ViewChild('current') private current?: ElementRef<HTMLInputElement>;

  readonly minLength = MIN_PASSWORD_LENGTH;
  currentPassword = '';
  password = '';
  confirm = '';
  errors: { current?: string; password?: string; confirm?: string } = {};
  error: string | null = null;
  saving = false;
  done = false;

  constructor(private userService: UserService) {
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.current?.nativeElement.focus());
  }

  save(): void {
    this.errors = {};
    if (!this.currentPassword) {
      this.errors.current = 'Type your current password.';
    }
    if (this.password.length < MIN_PASSWORD_LENGTH) {
      this.errors.password = `At least ${MIN_PASSWORD_LENGTH} characters.`;
    } else if (this.password !== this.confirm) {
      this.errors.confirm = 'The two passwords differ.';
    }
    if (Object.keys(this.errors).length) {
      return;
    }
    this.saving = true;
    this.error = null;
    this.userService.changePassword(this.currentPassword, this.password).pipe(finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.done = true;
        this.currentPassword = this.password = this.confirm = '';
      },
      error: error => this.error = apiErrorMessage(error)
    });
  }

  close(): void {
    this.closed.emit();
  }
}
