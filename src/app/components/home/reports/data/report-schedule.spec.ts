/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {describeSchedule, folderProblem, ruleProblem, statusBadge, suggestFolder} from './report-schedule';

describe('report schedules', () => {
  it('says a schedule in words', () => {
    expect(describeSchedule({frequency: 'DAILY', runTime: '07:00', timeZone: 'UTC'})).toBe('Every business day at 07:00 (UTC)');
    expect(describeSchedule({frequency: 'WEEKLY', dayNo: 5, runTime: '06:30', timeZone: 'Europe/London'}))
      .toBe('Every Friday at 06:30 (Europe/London)');
    expect(describeSchedule({frequency: 'MONTHLY', dayKind: 'BUSINESS', dayNo: 3, runTime: '07:00', timeZone: 'UTC'}))
      .toBe('On the 3rd business day of each month at 07:00 (UTC)');
    expect(describeSchedule({frequency: 'QUARTERLY', dayKind: 'CALENDAR', dayNo: 31, runTime: '07:00', timeZone: 'UTC'}))
      .toBe('On day 31 of each quarter at 07:00 (UTC)');
  });

  it('checks the rule as the server does', () => {
    expect(ruleProblem({frequency: 'DAILY', runTime: '25:00', timeZone: 'UTC'})).toContain('HH:mm');
    expect(ruleProblem({frequency: 'DAILY', runTime: '07:00', timeZone: ' '})).toBe('Give the time zone.');
    expect(ruleProblem({frequency: 'WEEKLY', dayNo: 8, runTime: '07:00', timeZone: 'UTC'})).toBe('Pick the weekday.');
    expect(ruleProblem({frequency: 'MONTHLY', dayKind: 'BUSINESS', dayNo: 21, runTime: '07:00', timeZone: 'UTC'})).not.toBe('');
    expect(ruleProblem({frequency: 'MONTHLY', dayKind: 'CALENDAR', dayNo: 31, runTime: '07:00', timeZone: 'UTC'})).toBe('');
  });

  it('checks and suggests folders', () => {
    expect(folderProblem('clients/monthly')).toBe('');
    expect(folderProblem('/clients/')).toBe('');
    expect(folderProblem('')).toBe('Give the folder the files go to.');
    expect(folderProblem('a/b/c/d')).toBe('The folder can be at most 3 levels deep.');
    expect(folderProblem('clients/..')).toContain(': ..');
    expect(folderProblem('a*b')).toContain(': a*b');
    expect(suggestFolder('Quarterly client packs!')).toBe('Quarterly-client-packs');
    expect(suggestFolder('***')).toBe('reports');
  });

  it('colours statuses', () => {
    expect(statusBadge('DONE')).toContain('text-bg-success');
    expect(statusBadge('PARTIAL')).toContain('text-bg-warning');
    expect(statusBadge('FAILED')).toContain('text-bg-danger');
  });
});
