/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/**
 * Classification schemes (GET /api/classification-schemes): a scheme such as GICS or SIC has levels, top first, and
 * codes on each level, each under a code of the level above. A system scheme (GICS) can't be changed on screen.
 */
export interface ClassificationSchemeItem {
  schemeId: number;
  alias: string;
  name: string;
  description: string | null;
  active: boolean;
  system: boolean;
  levelCount: number;
  codeCount: number;
  mappedSecurityCount: number;
}

/** inUse: it has codes or a profile uses it, so it can be renamed but not moved or removed */
export interface ClassificationLevel {
  levelId: number;
  alias: string;
  name: string;
  levelNo: number;
  codeCount: number;
  profileCount: number;
  inUse: boolean;
}

export interface ClassificationScheme {
  schemeId: number;
  alias: string;
  name: string;
  description: string | null;
  source: string | null;
  active: boolean;
  system: boolean;
  version: number;
  mappedSecurityCount: number;
  levels: ClassificationLevel[];
}

export interface ClassificationSchemeSave {
  alias: string | null;
  name: string;
  description: string | null;
  source: string | null;
  active: boolean;
  version: number | null;
}

export interface ClassificationCodeRef {
  codeId: number;
  code: string;
  name: string;
}

/** A code, with how many codes sit directly below it and its ancestors from the top (not itself) */
export interface ClassificationCode {
  codeId: number;
  levelId: number;
  levelNo: number;
  levelName: string;
  code: string;
  name: string;
  parentId: number | null;
  sortOrder: number;
  active: boolean;
  childCount: number;
  ancestors: ClassificationCodeRef[];
}

/** A new code (level and code set once) or a change (name, parent, sort order, active) */
export interface ClassificationCodeSave {
  levelId: number | null;
  code: string | null;
  name: string;
  parentId: number | null;
  sortOrder: number | null;
  active: boolean | null;
}

export interface ClassificationCodeImportResult {
  added: number;
  updated: number;
  unchanged: number;
}

/**
 * A security's code in one scheme (the Security screen): every active scheme, GICS first, plus an inactive one the
 * security is mapped in. codeId null = not mapped. A save sends schemeId and codeId only.
 */
export interface SecurityClassification {
  schemeId: number;
  schemeName: string;
  schemeActive: boolean;
  codeId: number | null;
  code: string | null;
  name: string | null;
  levelName: string | null;
  codeActive: boolean;
  ancestors: ClassificationCodeRef[];
}

/** A code picked in the Security screen's picker: what it shows */
export interface CodePick {
  codeId: number;
  code: string;
  name: string;
  levelName: string | null;
  active: boolean;
  ancestors: ClassificationCodeRef[];
}

export function pickOf(code: ClassificationCode): CodePick {
  return {codeId: code.codeId, code: code.code, name: code.name, levelName: code.levelName, active: code.active, ancestors: code.ancestors};
}

/** A security's mapping as the picker shows it; null when it has none */
export function pickOfMapping(mapping: SecurityClassification): CodePick | null {
  return mapping.codeId == null ? null : {
    codeId: mapping.codeId, code: mapping.code ?? '', name: mapping.name ?? '', levelName: mapping.levelName,
    active: mapping.codeActive, ancestors: mapping.ancestors ?? []
  };
}

/** The rows a new security starts with: every active scheme, GICS (system) first, then by name, none mapped */
export function emptyMappings(schemes: ClassificationSchemeItem[]): SecurityClassification[] {
  return schemes.filter(s => s.active)
    .sort((a, b) => Number(b.system) - Number(a.system) || a.name.localeCompare(b.name) || a.schemeId - b.schemeId)
    .map(s => ({schemeId: s.schemeId, schemeName: s.name, schemeActive: true, codeId: null, code: null, name: null, levelName: null,
      codeActive: true, ancestors: []}));
}

/** As the server checks them (ClassificationSchemeDomainService) */
export const SCHEME_ALIAS_PATTERN = /^[A-Z][A-Z0-9_]{1,19}$/;
export const LEVEL_ALIAS_PATTERN = /^[A-Z][A-Z0-9_]{1,39}$/;
export const NAME_MAX = 100;
export const TEXT_MAX = 255;
export const CODE_MAX = 40;
export const CODE_NAME_MAX = 255;

/** Where a code sits: the codes above it from the top, e.g. "45 Information Technology › 4530 Semiconductors …" */
export function ancestorPath(code: ClassificationCode): string {
  return code.ancestors.map(c => `${c.code} ${c.name}`).join(' › ');
}

/** A scheme row matches the list's text box by name, alias or description, any case */
export function schemeMatches(scheme: ClassificationSchemeItem, text: string): boolean {
  const t = text.trim().toLowerCase();
  return !t || [scheme.name, scheme.alias, scheme.description ?? ''].some(v => v.toLowerCase().includes(t));
}
