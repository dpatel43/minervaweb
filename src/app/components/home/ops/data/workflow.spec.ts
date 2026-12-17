/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {duration, fileSize, statusBadge, WorkflowRun} from './workflow';

export function wfRun(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    runId: 1001, batchName: '20261216', source: 'UPLOAD', status: 'SUCCEEDED', currentStep: 'FINISH', currentStepLabel: 'Finish',
    stepsDone: 5, stepsTotal: 5, roundNo: 1, cancelRequested: false, accountsTotal: 3, accountsDone: 3, accountsFailed: 0, blends: 1,
    fundsOfFunds: 1, composites: 1, rowsLoaded: 575, rowsRejected: 0, errorMessage: null, traceId: null,
    createdAt: '2026-12-16T17:00:00Z', startedAt: '2026-12-16T17:00:05Z', finishedAt: '2026-12-16T17:06:05Z', updatedAt: null, ...overrides
  };
}

describe('workflow helpers', () => {
  it('shows file sizes in the nearest unit', () => {
    expect(fileSize(74)).toBe('74 B');
    expect(fileSize(36 * 1024)).toBe('36 KB');
    expect(fileSize(8.4 * 1024 * 1024)).toBe('8.4 MB');
  });

  it('shows durations in minutes and hours', () => {
    expect(duration('2026-12-16T17:00:00Z', '2026-12-16T17:00:20Z')).toBe('< 1 min');
    expect(duration('2026-12-16T17:00:00Z', '2026-12-16T17:44:00Z')).toBe('44 min');
    expect(duration('2026-12-16T17:00:00Z', '2026-12-16T18:12:00Z')).toBe('1 h 12 min');
    expect(duration('2026-12-16T17:00:00Z', null, Date.parse('2026-12-16T17:21:00Z'))).toBe('21 min');
    expect(duration(null, null)).toBe('');
  });

  it('colours a status by how it went', () => {
    expect(statusBadge('SUCCEEDED')).toBe('text-bg-success');
    expect(statusBadge('PARTIAL')).toBe('text-bg-warning');
    expect(statusBadge('REJECTED')).toBe('text-bg-danger');
    expect(statusBadge('MONTH_PENDING')).toBe('text-bg-primary');
    expect(statusBadge('CANCELLED')).toBe('text-bg-secondary');
  });
});
