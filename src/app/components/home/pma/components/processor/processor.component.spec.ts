import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';

import {POLL_MS, ProcessorComponent} from './processor.component';
import {provideRouter} from '@angular/router';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {CalculationService} from '../../services/calculation.service';
import {CalculationJob} from '../../data/calculation-job';
import {CalculationGroup} from '../../data/calculation-group';
import {of, throwError} from 'rxjs';
import {HttpErrorResponse} from '@angular/common/http';

function job(overrides: Partial<CalculationJob> = {}): CalculationJob {
  return {
    jobId: 100001, accountId: 100010, accountName: 'Growth Equity', period: 'DAY',
    startDate: '2026-01-15', endDate: '2026-03-10', status: 'QUEUED', chunksTotal: 3, chunksDone: 0,
    cancelRequested: false, attempts: 0, createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z',
    ...overrides
  };
}

function group(overrides: Partial<CalculationGroup> = {}): CalculationGroup {
  return {
    groupId: 70, periods: ['DAY', 'MONTH'], startDate: '2026-11-02', endDate: '2026-11-13', accountsRequested: 2,
    accountsSkipped: 0, statusCounts: {QUEUED: 2, WAITING: 2}, createdAt: '2026-12-02T11:00:00Z', ...overrides
  };
}

describe('ProcessorComponent', () => {
  let component: ProcessorComponent;
  let fixture: ComponentFixture<ProcessorComponent>;
  let service: CalculationService;
  let recent: jasmine.Spy;
  let groups: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      // Not standalone: declared here with the modules PmaModule gives it
      declarations: [ProcessorComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), provideNoopAnimations()]
    })
      .compileComponents();
    service = TestBed.inject(CalculationService);
    recent = spyOn(service, 'recentJobs').and.returnValue(of([]));
    groups = spyOn(service, 'recentGroups').and.returnValue(of([]));
  });

  function create() {
    fixture = TestBed.createComponent(ProcessorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function text(): string {
    return fixture.nativeElement.textContent;
  }

  it('should create and show that there are no runs', () => {
    create();
    expect(component).toBeTruthy();
    expect(text()).toContain('No runs yet');
  });

  function pick(id: number, displayValue = `Account ${id}`, tag?: string) {
    component.userForm.get('accountPick').setValue({id, displayValue, tag});
  }

  it('submits only with accounts and dates in order', fakeAsync(() => {
    create();
    const spy = spyOn(service, 'submitGroup').and.returnValue(of(group()));
    component.onSubmit();
    fixture.detectChanges();
    expect(spy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(3);
    expect(component.check.error('accounts')).toBe('Pick at least one account');

    pick(100010, 'Growth Equity');
    tick();
    component.userForm.patchValue({range: {start: new Date(2026, 0, 2), end: new Date(2026, 0, 1)}});
    component.onSubmit();
    expect(spy).not.toHaveBeenCalled();
    expect(component.check.error('range.end')).toBe('Before the start date');

    component.userForm.patchValue({range: {start: new Date(2026, 0, 1), end: new Date(2026, 0, 1)}});
    component.onSubmit();
    expect(spy).toHaveBeenCalled();
    expect(spy.calls.mostRecent().args[0].accountIds).toEqual([100010]);
    expect(spy.calls.mostRecent().args[0].periods).toEqual(['DAY']);
    component.ngOnDestroy();
  }));

  it('collects picked accounts as chips, once each, and clears the search box', fakeAsync(() => {
    create();
    pick(1, 'Growth Equity');
    pick(2, 'Blend Test', 'Blend');
    pick(1, 'Growth Equity');
    tick();
    fixture.detectChanges();

    expect(component.accounts.map(a => a.id)).toEqual([1, 2]);
    expect(component.userForm.get('accountPick').value).toBeNull();
    const chips = fixture.nativeElement.querySelectorAll('.account-chip');
    expect(chips.length).toBe(2);
    expect(chips[1].textContent).toContain('Blend');
    expect(text()).toContain('2 of 200');

    chips[0].querySelector('.chip-remove').click();
    fixture.detectChanges();
    expect(component.accounts.map(a => a.id)).toEqual([2]);

    fixture.nativeElement.querySelector('.clear-accounts').click();
    fixture.detectChanges();
    expect(component.accounts).toEqual([]);
    expect(fixture.nativeElement.querySelector('.account-chip')).toBeNull();
  }));

  it('refuses a pick past 200 accounts', fakeAsync(() => {
    create();
    component.userForm.get('accounts').setValue(Array.from({length: 200}, (_, i) => ({id: i + 1, displayValue: `A${i}`})));
    pick(999, 'One too many');
    tick();
    expect(component.accounts.length).toBe(200);
    expect(component.pickRefused).toBe("One too many wasn't added: a run can have at most 200 accounts.");
  }));

  it('sends Daily + Monthly as both periods and shows the run with the accounts it skipped', fakeAsync(() => {
    recent.and.returnValue(of([job({jobId: 99, status: 'DONE', createdAt: '2026-12-01T09:00:00Z'})]));
    create();
    const spy = spyOn(service, 'submitGroup').and.returnValue(of(group({
      accountsRequested: 3, accountsSkipped: 1, statusCounts: {QUEUED: 1, WAITING: 1},
      jobs: [job({jobId: 1, groupId: 70}), job({jobId: 2, groupId: 70, period: 'MONTH', status: 'WAITING', waitsForJobIds: [1]})],
      skipped: [{accountId: 3, accountName: 'S&P 500', activeJobId: 7, reason: 'already has a Daily run running (job 7, 2026-01-01 to 2026-11-13)'}]
    })));
    pick(1);
    pick(2);
    pick(3);
    tick();
    component.userForm.patchValue({run: 'DAY_MONTH', range: {start: new Date(2026, 10, 2), end: new Date(2026, 10, 13)}});
    component.onSubmit();
    fixture.detectChanges();

    expect(spy.calls.mostRecent().args[0].periods).toEqual(['DAY', 'MONTH']);
    expect(spy.calls.mostRecent().args[0].accountIds).toEqual([1, 2, 3]);
    expect(fixture.nativeElement.querySelector('.alert-warning').textContent)
      .toContain('S&P 500 already has a Daily run running (job 7');
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    // the run, its status filter and two jobs (open, as just submitted) and the older single job
    expect(rows.length).toBe(5);
    expect(rows[0].classList).toContain('latest-job');
    expect(rows[0].textContent).toContain('2 accounts · 1 skipped');
    expect(rows[0].textContent).toContain('Daily + Monthly');
    expect(rows[0].textContent).toContain('1 queued · 1 waiting');
    expect(rows[1].textContent).toContain('2 of 2 jobs');
    expect(rows[3].textContent).toContain('Waiting');
    expect(rows[3].textContent).toContain('Waits for job 1');
    expect(rows[4].textContent).toContain('99');
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('shows why a run was refused', fakeAsync(() => {
    create();
    spyOn(service, 'submitGroup').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: {message: 'Nothing to run: every account already has a run.'}
    })));
    pick(100010);
    tick();
    component.userForm.patchValue({range: {start: new Date(2026, 0, 1), end: new Date(2026, 0, 2)}});
    component.onSubmit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.alert-danger').textContent).toContain('every account already has a run');
  }));

  it('opens a run to show its jobs and cancels all of them', () => {
    groups.and.returnValue(of([group({statusCounts: {DONE: 1, RUNNING: 1}})]));
    create();
    expect(text()).toContain('1 done · 1 running');
    const load = spyOn(service, 'group').and.returnValue(of(group({
      statusCounts: {DONE: 1, RUNNING: 1},
      jobs: [job({jobId: 1, groupId: 70, status: 'DONE'}), job({jobId: 2, groupId: 70, status: 'RUNNING', chunksDone: 0,
        currentChunkStart: '2026-11-01', startedAt: '2026-12-02T10:00:00Z'})]
    })));
    fixture.nativeElement.querySelector('.group-toggle').click();
    fixture.detectChanges();
    expect(load).toHaveBeenCalledWith(70, null, 0);
    // the filter row and the two jobs
    expect(fixture.nativeElement.querySelectorAll('tbody tr.group-job').length).toBe(3);
    expect(text()).toContain('2 of 2 jobs');

    const cancelled = group({
      statusCounts: {DONE: 1, CANCELLED: 1},
      jobs: [job({jobId: 1, groupId: 70, status: 'DONE'}), job({jobId: 2, groupId: 70, status: 'CANCELLED'})]
    });
    const cancel = spyOn(service, 'cancelGroup').and.returnValue(of(cancelled));
    groups.and.returnValue(of([{...cancelled, jobs: undefined}]));
    load.and.returnValue(of(cancelled));
    fixture.nativeElement.querySelector('.cancel-all').click();
    fixture.detectChanges();
    expect(cancel).toHaveBeenCalledWith(70);
    expect(text()).toContain('1 done · 1 cancelled');
    expect(fixture.nativeElement.querySelector('.cancel-all')).toBeNull();

    fixture.nativeElement.querySelector('.group-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr.group-job').length).toBe(0);
    component.ngOnDestroy();
  });

  it('shows why a waiting job was cancelled', () => {
    recent.and.returnValue(of([job({status: 'CANCELLED',
      errorMessage: 'Not run: job 7, which it waited for, failed. Retry job 7, then this one.'})]));
    create();
    expect(text()).toContain('Not run: job 7, which it waited for, failed.');
  });

  it('polls while a job is active and stops when it finishes', fakeAsync(() => {
    recent.and.returnValues(
      of([job({status: 'RUNNING', chunksDone: 1, currentChunkStart: '2026-02-01', startedAt: '2026-12-02T10:00:00Z'})]),
      of([job({status: 'RUNNING', chunksDone: 2, currentChunkStart: '2026-03-01', startedAt: '2026-12-02T10:00:00Z'})]),
      of([job({status: 'DONE', chunksDone: 3, startedAt: '2026-12-02T10:00:00Z', finishedAt: '2026-12-02T10:01:05Z'})]));
    create();
    expect(text()).toContain('Running Feb 2026 · 1/3 months');

    tick(POLL_MS);
    fixture.detectChanges();
    expect(text()).toContain('Running Mar 2026 · 2/3 months');

    tick(POLL_MS);
    fixture.detectChanges();
    expect(text()).toContain('Done');
    expect(text()).toContain('1m 05s');
    expect(recent).toHaveBeenCalledTimes(3);
    expect(recent.calls.mostRecent().args).toEqual([20, true]);

    tick(POLL_MS * 3);
    expect(recent).toHaveBeenCalledTimes(3);
    discardPeriodicTasks();
  }));

  it('shows a job started elsewhere on Refresh and then follows it', fakeAsync(() => {
    recent.and.returnValues(
      of([]),
      of([job({status: 'RUNNING', chunksDone: 1, currentChunkStart: '2026-02-01', startedAt: '2026-12-02T10:00:00Z'})]),
      of([job({status: 'DONE', chunksDone: 3, startedAt: '2026-12-02T10:00:00Z', finishedAt: '2026-12-02T10:01:05Z'})]));
    create();
    expect(text()).toContain('No runs yet');
    tick(POLL_MS * 3);
    expect(recent).toHaveBeenCalledTimes(1);

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.refresh-runs');
    expect(button.disabled).toBeFalse();
    button.click();
    fixture.detectChanges();
    expect(text()).toContain('Running Feb 2026 · 1/3 months');

    tick(POLL_MS);
    fixture.detectChanges();
    expect(text()).toContain('Done');
    expect(recent).toHaveBeenCalledTimes(3);
    discardPeriodicTasks();
  }));

  it('keeps polling through a failed refresh', fakeAsync(() => {
    recent.and.returnValues(
      of([job({status: 'RUNNING'})]),
      throwError(() => new HttpErrorResponse({status: 502})),
      of([job({status: 'DONE'})]));
    create();
    tick(POLL_MS);
    fixture.detectChanges();
    expect(text()).toContain("Couldn't refresh");

    tick(POLL_MS);
    fixture.detectChanges();
    expect(text()).not.toContain("Couldn't refresh");
    expect(text()).toContain('Done');
    discardPeriodicTasks();
  }));

  it('cancels an active job and resumes a cancelled one', () => {
    recent.and.returnValue(of([job({status: 'CANCELLED', chunksDone: 1, lastDoneDate: '2026-01-31'})]));
    create();
    const retry = spyOn(service, 'retry').and.returnValue(of(job({status: 'QUEUED', chunksDone: 1})));
    const button = fixture.nativeElement.querySelector('tbody button');
    expect(button.textContent).toContain('Resume');
    button.click();
    fixture.detectChanges();
    expect(retry).toHaveBeenCalledWith(100001);

    const cancel = spyOn(service, 'cancel').and.returnValue(of(job({status: 'RUNNING', cancelRequested: true})));
    fixture.nativeElement.querySelector('tbody button').click();
    fixture.detectChanges();
    expect(cancel).toHaveBeenCalledWith(100001);
    expect(text()).toContain('Cancelling after');
    expect(fixture.nativeElement.querySelector('tbody button')).toBeNull();
    component.ngOnDestroy();
  });

  it('formats durations', () => {
    create();
    const at = (seconds: number) => job({
      startedAt: '2026-12-02T10:00:00Z',
      finishedAt: new Date(Date.parse('2026-12-02T10:00:00Z') + seconds * 1000).toISOString()
    });
    expect(component.duration(at(45))).toBe('45s');
    expect(component.duration(at(192))).toBe('3m 12s');
    expect(component.duration(at(3900))).toBe('1h 05m');
    expect(component.duration(job())).toBe('');
  });

  describe('a profile run', () => {

    function runForProfile() {
      component.userForm.get('runFor').setValue('PROFILE');
      fixture.detectChanges();
    }

    it('switches the picker and sends only the profile', fakeAsync(() => {
      create();
      pick(1);
      tick();
      runForProfile();
      expect(component.accounts).toEqual([]);
      expect(fixture.nativeElement.querySelector('#account')).toBeNull();
      expect(fixture.nativeElement.querySelector('#profile')).not.toBeNull();
      expect(text()).toContain('Runs every account in the profile, for this profile only');

      const spy = spyOn(service, 'submitGroup').and.returnValue(of(group({
        profileId: 2, profileName: 'Country', status: 'CREATING', accountsRequested: 12345, accountsDone: 0,
        statusCounts: {}
      })));
      component.userForm.patchValue({range: {start: new Date(2026, 10, 1), end: new Date(2026, 10, 20)}});
      component.onSubmit();
      expect(spy).not.toHaveBeenCalled();
      expect(component.check.error('profile')).toBe('Pick a profile');

      component.userForm.get('profile').setValue({id: 2, displayValue: 'Country'});
      fixture.detectChanges();
      expect(text()).toContain("needs the accounts' default-profile Daily returns");
      component.onSubmit();
      fixture.detectChanges();
      const request = spy.calls.mostRecent().args[0];
      expect(request.profileId).toBe(2);
      expect(request.accountIds).toBeUndefined();

      component.userForm.get('profile').setValue({id: 1, displayValue: 'Account Security', tag: 'Default'});
      fixture.detectChanges();
      expect(text()).toContain('it saves their security returns');
      component.userForm.get('profile').setValue({id: 2, displayValue: 'Country'});

      // its jobs are still being made: the row shows how far, and isn't opened
      const row = fixture.nativeElement.querySelector('tbody tr');
      expect(row.textContent).toContain('Profile: Country · 12,345 accounts');
      expect(row.textContent).toContain('Creating jobs 0 of 12,345 accounts');
      expect(fixture.nativeElement.querySelector('tr.group-job')).toBeNull();
      expect(component.anyActive).toBeTrue();

      // back to accounts: the profile is dropped and accounts are checked again
      component.userForm.get('runFor').setValue('ACCOUNTS');
      expect(component.userForm.value.profile).toBeNull();
      component.onSubmit();
      expect(component.check.error('accounts')).toBe('Pick at least one account');
      component.ngOnDestroy();
      discardPeriodicTasks();
    }));

    it('shows the skipped note, cancelling and a stop in job creation', () => {
      groups.and.returnValue(of([
        group({groupId: 72, profileId: 2, profileName: 'Country', status: 'CANCELLING', accountsRequested: 15,
          accountsDone: 15, statusCounts: {DONE: 3, RUNNING: 1}}),
        group({groupId: 71, profileId: 1, profileName: 'Default', status: 'FAILED', accountsRequested: 5000,
          accountsDone: 3000, statusCounts: {DONE: 10},
          errorMessage: 'Stopped after account 400123: something went wrong on the server.'}),
        group({groupId: 70, profileId: 2, profileName: 'Country', status: 'CREATED', accountsRequested: 15,
          accountsDone: 15, accountsSkipped: 2, statusCounts: {DONE: 13},
          skippedNote: 'S&P 500 already has a Daily run running (job 7, 2026-01-01 to 2026-11-13).'})
      ]));
      create();
      const rows = fixture.nativeElement.querySelectorAll('tbody tr.group-row');
      expect(rows[0].textContent).toContain('Cancelling…');
      expect(rows[0].querySelector('.cancel-all')).toBeNull();
      expect(rows[1].textContent).toContain('Stopped creating jobs');
      expect(rows[1].textContent).toContain('Stopped after account 400123');
      expect(rows[1].textContent).toContain('10 done');
      expect(rows[2].textContent).toContain('2 skipped, latest: S&P 500 already has a Daily run running');
      component.ngOnDestroy();
    });

    it('pages an expanded group and narrows it to a status', () => {
      const counts = {DONE: 3, FAILED: 1};
      groups.and.returnValue(of([group({profileId: 2, profileName: 'Country', status: 'CREATED',
        accountsRequested: 4, accountsDone: 4, statusCounts: counts})]));
      create();
      const load = spyOn(service, 'group').and.callFake((id: number, status: string, page: number) => of(group({
        profileId: 2, status: 'CREATED', statusCounts: counts,
        jobs: status === 'FAILED' ? [job({jobId: 4, groupId: 70, status: 'FAILED', errorMessage: 'No returns'})]
          : page === 0 ? [job({jobId: 1, groupId: 70, status: 'DONE'}), job({jobId: 2, groupId: 70, status: 'DONE'})]
            : [job({jobId: 3, groupId: 70, status: 'DONE'}), job({jobId: 4, groupId: 70, status: 'FAILED'})]
      })));
      fixture.nativeElement.querySelector('.group-toggle').click();
      fixture.detectChanges();
      expect(text()).toContain('2 of 4 jobs');

      fixture.nativeElement.querySelector('.show-more').click();
      fixture.detectChanges();
      expect(load).toHaveBeenCalledWith(70, null, 1);
      expect(text()).toContain('4 of 4 jobs');
      expect(fixture.nativeElement.querySelector('.show-more')).toBeNull();

      // a refresh reads both pages shown
      load.calls.reset();
      component.refresh();
      expect(load.calls.allArgs()).toEqual([[70, null, 0], [70, null, 1]]);

      const failed = [...fixture.nativeElement.querySelectorAll('.job-filter button')]
        .find((b: HTMLElement) => b.textContent.trim() === 'Failed') as HTMLElement;
      failed.click();
      fixture.detectChanges();
      expect(load).toHaveBeenCalledWith(70, 'FAILED', 0);
      expect(text()).toContain('1 of 1 jobs');
      expect(text()).toContain('No returns');
      expect(failed.getAttribute('aria-pressed')).toBe('true');
      component.ngOnDestroy();
    });
  });
});
