/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

export class PmaHistoryRow {

  name: string;
  /** Numbered per response, for building the tree; nodePath finds the same node in another response */
  id: number;
  parentId: number;
  /** The node's identity, the same in every request and period, e.g. ACCOUNT=TOTAL/GICS_SECTOR=45 */
  nodePath: string;
  /** A security row's security id and long/short code; null on category rows */
  securityId?: number | null;
  longShortCode?: string | null;
  startDate: Date;
  endDate: Date;
  accountValues: Map<string, number>;
  benchmarkValues: Map<string, number>;
}
