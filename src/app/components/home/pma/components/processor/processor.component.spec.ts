import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';

import {POLL_MS, ProcessorComponent} from './processor.component';
import {provideRouter} from '@angular/router';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {CalculationService} from '../../services/calculation.service';
import {CalculationJob} from '../../data/calculation-job';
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

describe('ProcessorComponent', () => {
  let component: ProcessorComponent;
  let fixture: ComponentFixture<ProcessorComponent>;
  let service: CalculationService;
  let recent: jasmine.Spy;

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

  it('submits only with an account and dates in order', () => {
    create();
    const spy = spyOn(service, 'submit').and.returnValue(of(job()));
    component.onSubmit();
    fixture.detectChanges();
    expect(spy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.field-error').length).toBe(3);

    component.userForm.patchValue({account: {id: 100010}, range: {start: new Date(2026, 0, 2), end: new Date(2026, 0, 1)}});
    component.onSubmit();
    expect(spy).not.toHaveBeenCalled();
    expect(component.check.error('range.end')).toBe('Before the start date');

    component.userForm.patchValue({range: {start: new Date(2026, 0, 1), end: new Date(2026, 0, 1)}});
    component.onSubmit();
    expect(spy).toHaveBeenCalled();
    expect(spy.calls.mostRecent().args[0].period).toBe('DAY');
    component.ngOnDestroy();
  });

  it('shows the submitted job at the top, marked as the latest', () => {
    recent.and.returnValue(of([job({jobId: 99, status: 'DONE', createdAt: '2026-12-01T09:00:00Z'})]));
    create();
    const spy = spyOn(service, 'submit').and.returnValue(of(job({period: 'MONTH'})));
    component.userForm.patchValue({
      account: {id: 100010, displayValue: 'Growth Equity'}, period: 'MONTH',
      range: {start: new Date(2026, 0, 1), end: new Date(2026, 0, 31)}
    });
    component.onSubmit();
    fixture.detectChanges();

    expect(spy.calls.mostRecent().args[0].period).toBe('MONTH');
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].classList).toContain('latest-job');
    expect(rows[0].textContent).toContain('Monthly');
    expect(rows[0].textContent).toContain('Queued');
    component.ngOnDestroy();
  });

  it('shows why a run was refused', () => {
    create();
    spyOn(service, 'submit').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: {message: 'Growth Equity already has a Daily run running (job 7).'}
    })));
    component.userForm.patchValue({account: {id: 100010}, range: {start: new Date(2026, 0, 1), end: new Date(2026, 0, 2)}});
    component.onSubmit();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.alert-danger').textContent).toContain('already has a Daily run running');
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
});
