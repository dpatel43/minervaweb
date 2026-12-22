/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Component, DestroyRef, EventEmitter, OnInit, Output} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {
  ConnectionTest,
  ReportSchedule,
  RUN_STATUS_LABELS,
  ScheduleSettings,
  statusBadge,
  TARGET_LABELS
} from '../../data/report-schedule';
import {ReportScheduleService} from '../../services/report-schedule.service';

export const SCHEDULE_PAGE_SIZE = 50;

/**
 * Reports > Schedules: every schedule, server-paged and searched by name, with when it runs next and how its last run
 * went. Users with MANAGE_REPORT_SCHEDULES create, run now and delete them, and test the connection to the SFTP server;
 * others open them read-only.
 */
@Component({
  selector: 'app-report-schedules',
  templateUrl: './report-schedules.component.html',
  styleUrls: ['../report-list/report-list.component.css', './report-schedules.component.css'],
  standalone: false
})
export class ReportSchedulesComponent implements OnInit {

  @Output() edit = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();
  /** A run was started here: Documents gets its files */
  @Output() ran = new EventEmitter<void>();

  readonly size = SCHEDULE_PAGE_SIZE;
  readonly statusBadge = statusBadge;
  readonly runStatusLabels = RUN_STATUS_LABELS;
  canManage = false;
  schedules: ReportSchedule[] = [];
  total = 0;
  page = 0;
  loading = false;
  loaded = false;
  error = '';
  note = '';
  text = '';
  /** '' all, 'on', 'off' */
  shown: '' | 'on' | 'off' = '';
  deleting: ReportSchedule | null = null;
  running = new Set<number>();
  settings: ScheduleSettings | null = null;
  testing = false;
  test: ConnectionTest | null = null;

  private readonly search$ = new Subject<void>();

  constructor(private scheduleService: ReportScheduleService, private access: AccessService, private destroyRef: DestroyRef) {
  }

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page = 0;
      this.reload();
    });
    this.access.can$(Actions.MANAGE_REPORT_SCHEDULES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(can => this.canManage = can);
    this.scheduleService.settings().subscribe({next: s => this.settings = s, error: () => this.settings = null});
    this.reload();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.size));
  }

  get countNote(): string {
    return !this.loaded ? '' : this.total === 1 ? '1 schedule' : `${this.total} schedules`;
  }

  get emptyNote(): string {
    if (this.text.trim() || this.shown) {
      return 'No schedule matches.';
    }
    return 'No schedules yet. A schedule makes a report\'s or a template\'s files for an account, a profile\'s accounts or a'
      + ' composite\'s members at set times and puts them on the SFTP server' + (this.canManage ? ': start one with New schedule.' : '.');
  }

  /** "sftp://host:port/outbound/reports", or why there is none */
  get destination(): string {
    if (!this.settings) {
      return '';
    }
    return this.settings.server ? `sftp://${this.settings.server}${this.settings.root}` : 'No FTP server is set (Ops > Inbound Workflow > Settings)';
  }

  onSearch(): void {
    this.search$.next();
  }

  onShownChange(shown: '' | 'on' | 'off'): void {
    this.shown = shown;
    this.page = 0;
    this.reload();
  }

  goTo(page: number): void {
    if (page >= 0 && page < this.pageCount && page !== this.page) {
      this.page = page;
      this.reload();
    }
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    const active = this.shown === '' ? null : this.shown === 'on';
    this.scheduleService.find({text: this.text, active}, this.page, this.size)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.schedules = page.content ?? [];
          this.total = page.totalElements ?? this.schedules.length;
          this.loaded = true;
          if (!this.schedules.length && this.page > 0) {
            this.goTo(this.page - 1);
          }
        },
        error: e => this.error = apiErrorMessage(e)
      });
  }

  makesText(s: ReportSchedule): string {
    const name = s.templateId != null ? s.templateName : s.reportName;
    return `${name ?? '(deleted)'} · ${s.format === 'XLSX' ? 'Excel' : 'PDF'}`;
  }

  forText(s: ReportSchedule): string {
    const name = s.targetCode && s.targetName && s.targetCode !== s.targetName ? `${s.targetName} (${s.targetCode})` : s.targetName ?? s.targetCode;
    return `${TARGET_LABELS[s.targetKind]}: ${name ?? s.targetId}`;
  }

  onTest(): void {
    this.testing = true;
    this.test = null;
    this.scheduleService.testConnection().pipe(finalize(() => this.testing = false)).subscribe({
      next: t => this.test = t,
      error: e => this.test = {ok: false, message: apiErrorMessage(e)}
    });
  }

  onRunNow(s: ReportSchedule): void {
    this.note = '';
    this.error = '';
    this.running.add(s.scheduleId!);
    this.scheduleService.runNow(s.scheduleId!).pipe(finalize(() => this.running.delete(s.scheduleId!))).subscribe({
      next: run => {
        this.note = run.status === 'FAILED'
          ? `${s.name}: the run couldn't start. ${run.message ?? ''}`
          : `${s.name}: run started for ${run.itemCount} ${run.itemCount === 1 ? 'account' : 'accounts'}. Open it to follow the run.`;
        this.reload();
        this.ran.emit();
      },
      error: e => this.error = apiErrorMessage(e)
    });
  }

  confirmDelete(): void {
    const s = this.deleting;
    if (!s) {
      return;
    }
    this.scheduleService.delete(s).subscribe({
      next: () => {
        this.deleting = null;
        this.note = `Deleted ${s.name} and its runs.`;
        this.reload();
      },
      error: e => {
        this.deleting = null;
        this.error = apiErrorMessage(e);
      }
    });
  }

  trackSchedule(_: number, s: ReportSchedule): number | undefined {
    return s.scheduleId;
  }
}
