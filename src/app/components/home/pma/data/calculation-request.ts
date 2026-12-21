/** Which results a processor run calculates: daily returns, or monthly results built from the stored daily ones. */
export type CalculationPeriod = 'DAY' | 'MONTH';

/** A Processor run for several accounts: each gets its own jobs, of the same periods and dates */
export class CalculationGroupRequest {
  /** At most MAX_GROUP_ACCOUNTS */
  accountIds: number[];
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
