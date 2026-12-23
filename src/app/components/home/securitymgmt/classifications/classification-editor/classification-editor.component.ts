/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnDestroy, OnInit, Output} from '@angular/core';
import {Observable, Subject, Subscription} from 'rxjs';
import {debounceTime, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {
  ancestorPath, CODE_MAX, CODE_NAME_MAX, ClassificationCode, ClassificationLevel, ClassificationScheme, LEVEL_ALIAS_PATTERN,
  NAME_MAX, SCHEME_ALIAS_PATTERN, TEXT_MAX
} from '../../data/classification';
import {ClassificationService} from '../../services/classification.service';

/** A code in the tree: its children are read when it is first opened */
export interface CodeTreeRow {
  code: ClassificationCode;
  depth: number;
  expanded: boolean;
  loading: boolean;
  children: CodeTreeRow[] | null;
}

/** The header as edited */
interface SchemeForm {
  alias: string;
  name: string;
  source: string;
  description: string;
  active: boolean;
}

/** A code as edited: codeId null is a new one */
export interface CodeForm {
  codeId: number | null;
  levelId: number;
  code: string;
  name: string;
  parent: ClassificationCode | null;
  sortOrder: number;
  active: boolean;
  /** As read, for a change: the parent can't move once securities are mapped at or below, which only the server knows */
  original: ClassificationCode | null;
}

/**
 * One classification scheme: its header, its levels (top first) and its codes as a tree read a level at a time, with a
 * search, a panel to add or change a code and a CSV import. GICS (system) and every scheme for a user without
 * EDIT_CLASSIFICATIONS show read-only. The server checks every rule; the screen only explains them.
 */
@Component({
  selector: 'app-classification-editor',
  templateUrl: './classification-editor.component.html',
  styleUrls: ['./classification-editor.component.css'],
  standalone: false
})
export class ClassificationEditorComponent implements OnInit, OnDestroy {
  /** The scheme to open; 0 starts a new one */
  @Input() schemeId = 0;
  @Output() back = new EventEmitter<void>();

  readonly nameMax = NAME_MAX;
  readonly textMax = TEXT_MAX;
  readonly codeMax = CODE_MAX;
  readonly codeNameMax = CODE_NAME_MAX;
  readonly ancestorPath = ancestorPath;

  scheme: ClassificationScheme | null = null;
  form: SchemeForm = {alias: '', name: '', source: '', description: '', active: true};
  loading = false;
  saving = false;
  dirty = false;
  saved = false;
  submitted = false;
  loadError: string | null = null;
  saveError: string | null = null;
  staleVersion = false;

  /** Levels: one change at a time */
  newLevelAlias = '';
  newLevelName = '';
  renamingId: number | null = null;
  renameText = '';
  levelBusy = false;
  levelError: string | null = null;

  /** Codes */
  roots: CodeTreeRow[] = [];
  rows: CodeTreeRow[] = [];
  treeLoading = false;
  codeError: string | null = null;
  searchText = '';
  searchResults: ClassificationCode[] | null = null;
  searching = false;
  edit: CodeForm | null = null;
  codeSaving = false;
  codeSaveError: string | null = null;
  parentText = '';
  parentOptions: ClassificationCode[] = [];

  /** Import */
  importing = false;
  importNote: string | null = null;
  importError: string | null = null;

  private readonly searches = new Subject<string>();
  private readonly parentSearches = new Subject<string>();
  private readonly subscriptions = new Subscription();

  constructor(private classificationService: ClassificationService, private access: AccessService,
              @Inject(LOCALE_ID) private locale: string) {
  }

  ngOnInit(): void {
    this.subscriptions.add(this.searches.pipe(
      debounceTime(250),
      switchMap(text => {
        this.searching = true;
        return this.classificationService.search(this.schemeId, text).pipe(finalize(() => this.searching = false));
      })
    ).subscribe({
      next: found => this.searchResults = found ?? [],
      error: error => this.codeError = apiErrorMessage(error)
    }));
    this.subscriptions.add(this.parentSearches.pipe(
      debounceTime(250),
      switchMap(text => this.classificationService.search(this.schemeId, text, true, 100))
    ).subscribe({
      next: found => this.parentOptions = (found ?? []).filter(c => c.levelNo === (this.editLevel?.levelNo ?? 0) - 1).slice(0, 20),
      error: () => this.parentOptions = []
    }));
    this.load();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.scheme;
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_CLASSIFICATIONS);
  }

  get readOnly(): boolean {
    return !!this.scheme?.system || !this.canEdit;
  }

  get title(): string {
    return this.scheme ? `${this.scheme.name}` : 'New classification';
  }

  get levels(): ClassificationLevel[] {
    return this.scheme?.levels ?? [];
  }

  /** Levels move only while none is in use: once a code or a profile uses one, every level keeps its place */
  get levelsLocked(): boolean {
    return this.levels.some(l => l.inUse);
  }

  get aliasError(): string | null {
    if (!this.submitted || !this.isNew) {
      return null;
    }
    return SCHEME_ALIAS_PATTERN.test(this.form.alias.trim().toUpperCase())
      ? null : '2 to 20 letters, digits or _, starting with a letter';
  }

  get nameError(): string | null {
    return this.submitted && !this.form.name.trim() ? 'Required' : null;
  }

  get newLevelAliasProblem(): string | null {
    const alias = this.newLevelAlias.trim().toUpperCase();
    return !alias || LEVEL_ALIAS_PATTERN.test(alias) ? null : '2 to 40 letters, digits or _, starting with a letter';
  }

  count(value: number): string {
    return (value ?? 0).toLocaleString(this.locale);
  }

  changed(): void {
    this.dirty = true;
    this.saved = false;
  }

  // --- scheme ---

  load(): void {
    this.loadError = null;
    this.saveError = null;
    this.staleVersion = false;
    if (!this.schemeId) {
      this.scheme = null;
      this.form = {alias: '', name: '', source: '', description: '', active: true};
      this.dirty = false;
      return;
    }
    this.loading = true;
    this.classificationService.findScheme(this.schemeId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: scheme => {
          this.setScheme(scheme);
          this.loadTree();
        },
        error: error => this.loadError = apiErrorMessage(error)
      });
  }

  discard(): void {
    if (this.scheme) {
      this.setScheme(this.scheme);
    }
  }

  save(): void {
    if (this.readOnly || this.saving) {
      return;
    }
    this.submitted = true;
    if (this.aliasError || this.nameError) {
      return;
    }
    const isNew = this.isNew;
    this.saving = true;
    this.saveError = null;
    this.staleVersion = false;
    this.classificationService.saveScheme(isNew ? null : this.schemeId, {
      alias: isNew ? this.form.alias.trim().toUpperCase() : null,
      name: this.form.name.trim(),
      source: this.form.source.trim() || null,
      description: this.form.description.trim() || null,
      active: this.form.active,
      version: this.scheme?.version ?? null
    }).pipe(finalize(() => this.saving = false))
      .subscribe({
        next: scheme => {
          this.schemeId = scheme.schemeId;
          this.setScheme(scheme);
          this.saved = true;
          if (isNew) {
            this.loadTree();
          }
        },
        error: error => {
          this.saveError = apiErrorMessage(error);
          this.staleVersion = error?.status === 409 && !isNew;
        }
      });
  }

  goBack(): void {
    this.back.emit();
  }

  private setScheme(scheme: ClassificationScheme): void {
    this.scheme = scheme;
    this.form = {
      alias: scheme.alias, name: scheme.name, source: scheme.source ?? '', description: scheme.description ?? '',
      active: scheme.active
    };
    this.dirty = false;
    this.submitted = false;
  }

  // --- levels ---

  addLevel(): void {
    const alias = this.newLevelAlias.trim().toUpperCase();
    const name = this.newLevelName.trim();
    if (!alias || !name || this.newLevelAliasProblem) {
      this.levelError = 'A level needs an alias (2 to 40 letters, digits or _) and a name.';
      return;
    }
    this.levelCall(this.classificationService.addLevel(this.schemeId, alias, name), () => {
      this.newLevelAlias = '';
      this.newLevelName = '';
    });
  }

  startRename(level: ClassificationLevel): void {
    this.renamingId = level.levelId;
    this.renameText = level.name;
    this.levelError = null;
  }

  saveRename(level: ClassificationLevel): void {
    const name = this.renameText.trim();
    if (!name || name === level.name) {
      this.renamingId = null;
      return;
    }
    this.levelCall(this.classificationService.renameLevel(this.schemeId, level.levelId, name), () => this.renamingId = null);
  }

  removeLevel(level: ClassificationLevel): void {
    if (!confirm(`Remove the level ${level.name}?`)) {
      return;
    }
    this.levelCall(this.classificationService.removeLevel(this.schemeId, level.levelId));
  }

  moveLevel(index: number, step: number): void {
    const ids = this.levels.map(l => l.levelId);
    const to = index + step;
    if (to < 0 || to >= ids.length) {
      return;
    }
    [ids[index], ids[to]] = [ids[to], ids[index]];
    this.levelCall(this.classificationService.reorderLevels(this.schemeId, ids));
  }

  levelUse(level: ClassificationLevel): string {
    const parts: string[] = [];
    if (level.codeCount) {
      parts.push(`${this.count(level.codeCount)} code${level.codeCount === 1 ? '' : 's'}`);
    }
    if (level.profileCount) {
      parts.push(`${this.count(level.profileCount)} profile${level.profileCount === 1 ? '' : 's'}`);
    }
    return parts.join(', ');
  }

  private levelCall(call: Observable<ClassificationScheme>, after?: () => void): void {
    if (this.levelBusy) {
      return;
    }
    this.levelBusy = true;
    this.levelError = null;
    call.pipe(finalize(() => this.levelBusy = false)).subscribe({
      next: scheme => {
        this.scheme = {...scheme};
        after?.();
        this.loadTree();
      },
      error: error => this.levelError = apiErrorMessage(error)
    });
  }

  // --- codes: tree and search ---

  loadTree(): void {
    if (!this.scheme) {
      return;
    }
    const opened = new Set<number>();
    const walk = (list: CodeTreeRow[]) => list.filter(r => r.expanded).forEach(r => {
      opened.add(r.code.codeId);
      walk(r.children ?? []);
    });
    walk(this.roots);
    this.treeLoading = true;
    this.codeError = null;
    this.classificationService.children(this.schemeId, null)
      .pipe(finalize(() => this.treeLoading = false))
      .subscribe({
        next: codes => {
          this.roots = (codes ?? []).map(code => this.treeRow(code, 0));
          this.reopen(this.roots, opened);
          this.flatten();
        },
        error: error => this.codeError = apiErrorMessage(error)
      });
  }

  toggle(row: CodeTreeRow): void {
    if (!row.code.childCount) {
      return;
    }
    row.expanded = !row.expanded;
    if (row.expanded && row.children === null) {
      this.readChildren(row);
    }
    this.flatten();
  }

  onSearch(text: string): void {
    this.searchText = text;
    if (text.trim()) {
      this.searches.next(text.trim());
    } else {
      this.searchResults = null;
    }
  }

  trackRow(_: number, row: CodeTreeRow): number {
    return row.code.codeId;
  }

  levelName(levelNo: number): string {
    return this.levels.find(l => l.levelNo === levelNo)?.name ?? `Level ${levelNo}`;
  }

  private readChildren(row: CodeTreeRow, after?: () => void): void {
    row.loading = true;
    this.classificationService.children(this.schemeId, row.code.codeId)
      .pipe(finalize(() => {
        row.loading = false;
        this.flatten();
      }))
      .subscribe({
        next: codes => {
          row.children = (codes ?? []).map(code => this.treeRow(code, row.depth + 1));
          after?.();
        },
        error: error => this.codeError = apiErrorMessage(error)
      });
  }

  /** Opens again the rows that were open before a reload */
  private reopen(list: CodeTreeRow[], opened: Set<number>): void {
    list.filter(row => opened.has(row.code.codeId) && row.code.childCount).forEach(row => {
      row.expanded = true;
      this.readChildren(row, () => this.reopen(row.children ?? [], opened));
    });
  }

  private treeRow(code: ClassificationCode, depth: number): CodeTreeRow {
    return {code, depth, expanded: false, loading: false, children: null};
  }

  private flatten(): void {
    const rows: CodeTreeRow[] = [];
    const walk = (list: CodeTreeRow[]) => list.forEach(row => {
      rows.push(row);
      if (row.expanded && row.children) {
        walk(row.children);
      }
    });
    walk(this.roots);
    this.rows = rows;
  }

  // --- codes: add and change ---

  get editLevel(): ClassificationLevel | undefined {
    return this.levels.find(l => l.levelId === this.edit?.levelId);
  }

  /** The level a new code at the top goes on */
  get topLevel(): ClassificationLevel | undefined {
    return this.levels.find(l => l.levelNo === 1);
  }

  /** The level below a code, if the scheme has one */
  levelBelow(code: ClassificationCode): ClassificationLevel | undefined {
    return this.levels.find(l => l.levelNo === code.levelNo + 1);
  }

  newTopCode(): void {
    const level = this.topLevel;
    if (level) {
      this.openEdit({codeId: null, levelId: level.levelId, code: '', name: '', parent: null, sortOrder: 0, active: true, original: null});
    }
  }

  newChildCode(parent: ClassificationCode): void {
    const level = this.levelBelow(parent);
    if (level) {
      this.openEdit({codeId: null, levelId: level.levelId, code: '', name: '', parent, sortOrder: 0, active: true, original: null});
    }
  }

  openCode(code: ClassificationCode): void {
    const parent = code.parentId == null ? null : {
      ...code, codeId: code.parentId, code: code.ancestors[code.ancestors.length - 1]?.code ?? '',
      name: code.ancestors[code.ancestors.length - 1]?.name ?? '', levelNo: code.levelNo - 1, ancestors: code.ancestors.slice(0, -1)
    } as ClassificationCode;
    this.openEdit({
      codeId: code.codeId, levelId: code.levelId, code: code.code, name: code.name, parent, sortOrder: code.sortOrder,
      active: code.active, original: code
    });
  }

  closeEdit(): void {
    this.edit = null;
    this.codeSaveError = null;
  }

  onParentSearch(text: string): void {
    this.parentText = text;
    if (text.trim()) {
      this.parentSearches.next(text.trim());
    } else {
      this.parentOptions = [];
    }
  }

  pickParent(code: ClassificationCode): void {
    if (this.edit) {
      this.edit.parent = code;
      this.parentText = '';
      this.parentOptions = [];
    }
  }

  saveCode(): void {
    const edit = this.edit;
    if (!edit || this.readOnly || this.codeSaving) {
      return;
    }
    const isNew = edit.codeId == null;
    if ((isNew && !edit.code.trim()) || !edit.name.trim()) {
      this.codeSaveError = isNew ? 'A code and a name are required.' : 'A name is required.';
      return;
    }
    if ((this.editLevel?.levelNo ?? 1) > 1 && !edit.parent) {
      this.codeSaveError = `Pick the code of ${this.levelName((this.editLevel?.levelNo ?? 2) - 1)} it sits under.`;
      return;
    }
    this.codeSaving = true;
    this.codeSaveError = null;
    this.classificationService.saveCode(this.schemeId, edit.codeId, {
      levelId: isNew ? edit.levelId : null,
      code: isNew ? edit.code.trim() : null,
      name: edit.name.trim(),
      parentId: edit.parent?.codeId ?? null,
      sortOrder: edit.sortOrder ?? 0,
      active: edit.active
    }).pipe(finalize(() => this.codeSaving = false))
      .subscribe({
        next: code => {
          this.openCode(code);
          this.afterCodeSaved(isNew);
        },
        error: error => this.codeSaveError = apiErrorMessage(error)
      });
  }

  /** The tree as stored now, opened as it was */
  private afterCodeSaved(isNew: boolean): void {
    if (isNew) {
      this.reloadScheme();
    }
    if (this.searchResults) {
      this.onSearch(this.searchText);
    }
    this.loadTree();
  }

  private reloadScheme(): void {
    this.classificationService.findScheme(this.schemeId).subscribe({
      next: scheme => this.scheme = {...scheme},
      error: () => undefined
    });
  }

  private openEdit(form: CodeForm): void {
    this.edit = form;
    this.codeSaveError = null;
    this.parentText = '';
    this.parentOptions = [];
  }

  // --- import ---

  onImportFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.importing) {
      return;
    }
    this.importing = true;
    this.importNote = null;
    this.importError = null;
    this.classificationService.importCodes(this.schemeId, file)
      .pipe(finalize(() => this.importing = false))
      .subscribe({
        next: result => {
          this.importNote = `${file.name}: ${this.count(result.added)} added, ${this.count(result.updated)} changed, `
            + `${this.count(result.unchanged)} unchanged.`;
          this.reloadScheme();
          this.loadTree();
        },
        error: error => this.importError = apiErrorMessage(error)
      });
  }
}
