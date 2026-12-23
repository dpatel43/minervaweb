/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

export type ProfileTypeCode = 'DEFAULT' | 'CLASSIFICATION';

export const PROFILE_TYPES: { code: ProfileTypeCode, name: string, note: string }[] = [
  {code: 'DEFAULT', name: 'Default', note: 'The profile every daily calculation of its accounts uses; an account has one.'},
  {code: 'CLASSIFICATION', name: 'Classification', note: 'An extra breakdown calculated for its accounts, e.g. by sector.'}
];

export function profileTypeName(code: string | null | undefined): string {
  return PROFILE_TYPES.find(t => t.code === code)?.name ?? code ?? '';
}

export interface ProfileRow {
  profileId: number;
  name: string;
  description: string;
  profileTypeCode: ProfileTypeCode;
  systemRecord: boolean;
  /** Classification aliases from the root down, e.g. ['ACCOUNT', 'GICS', 'SECURITY'] */
  levels: string[];
  accountCount: number;
  fieldCount: number;
  /** ISO local date-time */
  lastModifiedDate: string | null;
}

export interface ProfileSearch {
  text?: string;
  profileTypeCode?: ProfileTypeCode;
}

export const PROFILE_SEARCH_KEYS = ['text', 'profileTypeCode'] as const;

export interface ProfilePageRequest {
  page: number;
  size: number;
  /** A row field name, or '' for the API's default (name) */
  sort: string;
  direction: 'asc' | 'desc' | '';
}

export interface ClassificationOption {
  classificationId: number;
  /** ACCOUNT (always the first level), SECURITY (always the last) or a middle level such as GICS */
  alias: string;
  name: string;
  /** ROOT, LEAF, ATTRIBUTE (a column of the security, e.g. Country) or MAPPED (a level of a scheme such as GICS) */
  sourceType?: string | null;
  /** A MAPPED level's scheme and its place in it (1 = top) */
  schemeId?: number | null;
  schemeName?: string | null;
  levelNo?: number | null;
}

/** The picker's groups: the security attributes, then each scheme's levels top first, as the API orders them */
export interface LevelGroup {
  label: string;
  options: ClassificationOption[];
}

export function groupLevels(options: ClassificationOption[]): LevelGroup[] {
  const groups: LevelGroup[] = [];
  const groupOf = (label: string) => {
    let group = groups.find(g => g.label === label);
    if (!group) {
      group = {label, options: []};
      groups.push(group);
    }
    return group;
  };
  for (const option of options) {
    if (option.sourceType === 'MAPPED' && option.schemeName) {
      groupOf(option.schemeName).options.push(option);
    } else {
      groupOf(option.sourceType === 'ATTRIBUTE' ? 'Security attributes' : 'Other').options.push(option);
    }
  }
  return groups;
}

/** Two levels of one scheme in the wrong order: a profile must go down a scheme's levels top first */
export function outOfOrder(upper: ClassificationOption | undefined, lower: ClassificationOption | undefined): boolean {
  return !!upper?.schemeId && upper.schemeId === lower?.schemeId && (upper.levelNo ?? 0) > (lower.levelNo ?? 0);
}

/**
 * Where a new level goes among the middle levels: a scheme's level right above the first deeper level of its scheme
 * already there, so the scheme stays top first; anything else at the end
 */
export function placeLevel(middle: ClassificationOption[], added: ClassificationOption): number {
  if (added.schemeId) {
    const deeper = middle.findIndex(m => m.schemeId === added.schemeId && (m.levelNo ?? 0) > (added.levelNo ?? 0));
    if (deeper >= 0) {
      return deeper;
    }
  }
  return middle.length;
}

export interface ProfileFieldOption {
  fieldId: number;
  name: string;
  fieldType: string | null;
  /** Shown by the system profiles and read by the report screens; a new profile starts with these */
  standard: boolean;
  /** Attribution reads it, so every profile has it on both kinds of row */
  required: boolean;
  /**
   * Stored with the calculated results (the field has a PERSIST_COLUMN). A profile can't map one that isn't: the
   * screen lists it only when the profile already maps it, so it can be unticked.
   */
  persisted: boolean;
}

export interface ProfileAccount {
  accountId: number;
  accountCode?: string | null;
  accountName?: string | null;
}

export interface ProfileDetail {
  /** 0 for a new profile */
  profileId: number;
  name: string;
  description: string;
  profileTypeCode: ProfileTypeCode;
  /** Classification ids from the root down */
  levelIds: number[];
  categoryFieldIds: number[];
  securityFieldIds: number[];
  /**
   * How many accounts the profile is calculated for (the API fills it in). The accounts are listed a page at a time
   * and changed with their own calls, since a profile can have a million; a save ignores this
   */
  accountCount?: number;
  /** The API fills these in */
  systemRecord?: boolean;
  hasResults?: boolean;
  createDate?: string | null;
  /** Sent back on save as loaded, so the API can tell whether someone else saved since */
  lastModifiedDate?: string | null;
}

/** Accounts to add to and take off a profile in one call (at most PROFILE_ACCOUNT_CHANGE_LIMIT ids in all) */
export interface ProfileAccountsChange {
  add?: number[];
  remove?: number[];
}

export interface ProfileAccountsChanged {
  added: number;
  removed: number;
  /** The profile's account count after the change */
  accountCount: number;
}

export const PROFILE_ACCOUNT_CHANGE_LIMIT = 1000;

export const ROOT_ALIAS = 'ACCOUNT';
export const LEAF_ALIAS = 'SECURITY';
export const PROFILE_NAME_MAX_LENGTH = 100;
export const PROFILE_DESCRIPTION_MAX_LENGTH = 100;

/** A level's label: the classification's name, with GICS spelled as such */
export function levelLabel(alias: string, name?: string | null): string {
  if (alias === 'GICS') {
    return 'GICS sector';
  }
  return name || alias.charAt(0) + alias.slice(1).toLowerCase();
}

/** A level as a profile lists it: a scheme's level carries the scheme's name, e.g. "SIC · Division" ("GICS Sector" as is) */
export function profileLevelLabel(option: ClassificationOption): string {
  const name = levelLabel(option.alias, option.name);
  return option.sourceType === 'MAPPED' && option.schemeName && !name.toLowerCase().startsWith(option.schemeName.toLowerCase())
    ? `${option.schemeName} · ${name}` : name;
}
