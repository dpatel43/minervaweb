/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

export class PmaSummaryExportRow {

  name: string;
  id: number;
  parentId: number;
  /** Set on security rows only */
  securityId?: number | null;
  longShortCode?: string | null;
  accountValues: Map<string, number>;
  benchmarkValues: Map<string, number>;
}
