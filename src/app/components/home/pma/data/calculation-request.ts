/** Which results a processor run calculates: daily returns, or monthly results built from the stored daily ones. */
export type CalculationPeriod = 'DAY' | 'MONTH';

export class CalculationRequest {
  accountId: number;
  startDate: Date;
  endDate: Date;
  period: CalculationPeriod;
}
