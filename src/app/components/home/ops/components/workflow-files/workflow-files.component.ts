/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges} from '@angular/core';
import {PageEvent} from '@angular/material/paginator';
import {Subject, Subscription} from 'rxjs';
import {debounceTime, finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {downloadBlob} from '../../../../common/table-export/table-export';
import {
  ALL_WORKFLOWS, filePrefix, fileSize, statusBadge, WorkflowFile, WorkflowFileType, WorkflowRun, WorkflowType
} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';

/** What a chosen file holds, by its name's prefix among the workflow type's file kinds, before it is sent; null: none */
export function fileKind(name: string, fileTypes: WorkflowFileType[]): string | null {
  return kindOf(name, fileTypes)?.label ?? null;
}

/**
 * The kind a file name is of: prefix_batch.csv, any letter case; the longest prefix that fits, as the server picks, so
 * security_classifications_1.csv isn't taken for a "security" kind. Prefixes may hold underscores (corporate_actions).
 */
function kindOf(name: string, fileTypes: WorkflowFileType[]): WorkflowFileType | null {
  const lower = name.trim().toLowerCase();
  return fileTypes.filter(type => lower.endsWith('.csv') && lower.startsWith(filePrefix(type) + '_')
      && lower.length > filePrefix(type).length + 5)
    .reduce<WorkflowFileType | null>((best, type) => !best || filePrefix(type).length > filePrefix(best).length ? type : best, null);
}

/** The batch a file name says it belongs to: positions_20261216.csv → 20261216; '' for a name of no kind */
export function batchOf(name: string, fileTypes: WorkflowFileType[]): string {
  const kind = kindOf(name, fileTypes);
  const trimmed = name.trim();
  return kind ? trimmed.substring(filePrefix(kind).length + 1, trimmed.length - 4) : '';
}

/**
 * Every file received, newest first, by state or name; and the upload of a batch by hand, which goes through the same
 * checks and order as one from the FTP folder. An upload opens its run. Both are of the workflow type picked over the
 * sections; with All the list is every type's and there is nothing to upload to.
 */
@Component({
  selector: 'app-workflow-files',
  templateUrl: './workflow-files.component.html',
  styleUrls: ['./workflow-files.component.css'],
  standalone: false
})
export class WorkflowFilesComponent implements OnInit, OnChanges, OnDestroy {
  /** A type's code, ALL, or null for the API's default (every type's files; uploads to the default type) */
  @Input() workflowType: string | null = null;
  @Input() types: WorkflowType[] = [];
  /** More than one type: say each file's type */
  @Input() showTypes = false;

  /** An uploaded batch's run, or a file's run link */
  @Output() openRun = new EventEmitter<WorkflowRun | number>();

  readonly statusBadge = statusBadge;
  readonly fileSize = fileSize;
  readonly pageSizeOptions = [50, 100, 200];
  readonly states = [
    {value: '', label: 'All'}, {value: 'RECEIVED', label: 'Waiting to load'}, {value: 'LOADING', label: 'Loading'},
    {value: 'LOADED', label: 'Loaded'}, {value: 'REJECTED', label: 'Rejected'}, {value: 'DUPLICATE', label: 'Duplicate'}
  ];

  // upload
  chosen: File[] = [];
  batchName = '';
  dragging = false;
  uploading = false;
  uploadError: string | null = null;
  fileTypes: WorkflowFileType[] = [];

  // list
  files: WorkflowFile[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 50;
  state = '';
  text = '';
  loading = false;
  loaded = false;
  error: string | null = null;

  private readonly search = new Subject<void>();
  private searchSub?: Subscription;
  private load?: Subscription;

  constructor(private workflowService: WorkflowService) {
  }

  ngOnInit(): void {
    this.searchSub = this.search.pipe(debounceTime(300)).subscribe(() => this.applyFilters());
    this.loadFileTypes();
    this.refresh();
  }

  /** Another type picked: its files and file kinds; files chosen for the last one are dropped */
  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['workflowType'];
    if (change && !change.firstChange) {
      this.clearChosen();
      this.loadFileTypes();
      this.applyFilters();
    }
  }

  /** Every type's files: nothing to upload to */
  get allTypes(): boolean {
    return this.workflowType === ALL_WORKFLOWS;
  }

  /** A file's type by name: "Demo" for DEMO */
  typeName(code: string): string {
    return this.types.find(type => type.code === code)?.name ?? code;
  }

  fileKind(name: string): string | null {
    return fileKind(name, this.fileTypes);
  }

  ngOnDestroy(): void {
    this.searchSub?.unsubscribe();
    this.load?.unsubscribe();
  }

  /** The chosen files that can't be one of a batch, by name */
  get unknownFiles(): File[] {
    return this.chosen.filter(file => !this.fileKind(file.name));
  }

  get canUpload(): boolean {
    return this.chosen.length > 0 && !this.unknownFiles.length && !this.uploading && !this.allTypes;
  }

  choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging = true;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }

  remove(file: File): void {
    this.chosen = this.chosen.filter(f => f !== file);
  }

  clearChosen(): void {
    this.chosen = [];
    this.batchName = '';
    this.uploadError = null;
  }

  upload(): void {
    if (!this.canUpload) {
      return;
    }
    this.uploading = true;
    this.uploadError = null;
    this.workflowService.upload(this.workflowType, this.batchName, this.chosen).pipe(finalize(() => this.uploading = false)).subscribe({
      next: run => {
        this.clearChosen();
        this.refresh();
        this.openRun.emit(run);
      },
      error: error => this.uploadError = apiErrorMessage(error)
    });
  }

  onText(): void {
    this.search.next();
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.refresh();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.pageSize = event.pageSize;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = this.workflowService.files(this.workflowType, this.state || null, this.text, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.files = page.content ?? [];
          this.total = page.totalElements ?? 0;
          this.loaded = true;
          this.error = null;
        },
        error: error => {
          this.loaded = true;
          this.error = apiErrorMessage(error);
        }
      });
  }

  downloadRejects(file: WorkflowFile): void {
    this.workflowService.fileRejects(file.fileId).subscribe({
      next: text => downloadBlob(new Blob([text], {type: 'text/csv;charset=utf-8'}), file.fileName.replace(/\.csv$/i, '') + '-rejected-lines.csv'),
      error: error => this.error = apiErrorMessage(error)
    });
  }

  stateLabel(file: WorkflowFile): string {
    return this.states.find(s => s.value === file.state)?.label ?? file.state;
  }

  /** "16 Dec 17:01" */
  time(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const date = new Date(iso);
    return date.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) + ' '
      + date.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});
  }

  private loadFileTypes(): void {
    if (this.allTypes) {
      this.fileTypes = [];
      return;
    }
    this.workflowService.fileTypes(this.workflowType).subscribe({next: types => this.fileTypes = types ?? [], error: () => this.fileTypes = []});
  }

  private add(files: File[]): void {
    const names = new Set(this.chosen.map(f => f.name.toLowerCase()));
    for (const file of files) {
      if (!names.has(file.name.toLowerCase())) {
        this.chosen = [...this.chosen, file];
        names.add(file.name.toLowerCase());
      }
    }
    if (!this.batchName && this.chosen.length) {
      this.batchName = batchOf(this.chosen[0].name, this.fileTypes);
    }
    this.uploadError = null;
  }
}
