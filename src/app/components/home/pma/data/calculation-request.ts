/** Which results a processor run calculates: daily returns, or monthly results built from the stored daily ones. */
export type CalculationPeriod = 'DAY' | 'MONTH';

/**
 * A Processor run for chosen accounts or for one profile (not both): each account gets its own jobs, of the same
 * periods and dates. A profile's run calculates all of its accounts, for that profile only.
 */
export class CalculationGroupRequest {
  /** At most MAX_GROUP_ACCOUNTS */
  accountIds?: number[];
  profileId?: number;
  /** DAY, MONTH or both: with both, each account's MONTH job waits for its DAY job */
  periods: CalculationPeriod[];
  startDate: Date;
  endDate: Date;
}

/** The most accounts one run may have, as the backend allows */
export const MAX_GROUP_ACCOUNTS = 200;

export class CalculationRequest {
  accountId: number;
  startDate: Date;
  endDate: Date;
  period: CalculationPeriod;
}
