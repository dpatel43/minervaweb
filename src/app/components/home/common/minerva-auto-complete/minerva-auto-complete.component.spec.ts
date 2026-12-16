import { ComponentFixture, TestBed, fakeAsync, tick, waitForAsync } from '@angular/core/testing';
import {of} from 'rxjs';
import {CacheService} from '../../../../services/cache.service';

import { MinervaAutoCompleteComponent } from './minerva-auto-complete.component';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';

describe('MinervaAutoCompleteComponent', () => {
  let component: MinervaAutoCompleteComponent<unknown>;
  let fixture: ComponentFixture<MinervaAutoCompleteComponent<unknown>>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [ MinervaAutoCompleteComponent ],
      imports: [MineraCommonModule],
      providers: apiTestingProviders
    })
    .compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(MinervaAutoCompleteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('drops the earlier pick when the text is changed or cleared', () => {
    const changes: unknown[] = [];
    component.registerOnChange(v => changes.push(v));
    component.writeValue({id: 1, displayValue: 'Growth Equity'} as any);
    expect(changes).toEqual([]);
    component.searchResultCtrl.setValue('Growth Eq');
    component.searchResultCtrl.setValue('  ');
    expect(changes).toEqual(['Growth Eq', null]);
  });

  it('disables its input with the form control', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    component.setDisabledState(true);
    fixture.detectChanges();
    expect(input.disabled).toBeTrue();
    component.setDisabledState(false);
    fixture.detectChanges();
    expect(input.disabled).toBeFalse();
  });

  it('reports touched when the input is left with no suggestions open', () => {
    const touched = jasmine.createSpy('touched');
    component.registerOnTouched(touched);
    fixture.nativeElement.querySelector('input').dispatchEvent(new Event('blur'));
    expect(touched).toHaveBeenCalled();
  });

  it('asks its search function instead of the cache when it has one', fakeAsync(() => {
    const cache = spyOn(TestBed.inject(CacheService), 'findResults').and.returnValue(of([]));
    const search = jasmine.createSpy('search').and.returnValue(of([{id: 100010, displayValue: 'GROWTH · Growth Equity'}]));
    component.cacheName = 'accountCache';
    component.search = search;

    component.searchResultCtrl.setValue('gro');
    tick(500);

    expect(search).toHaveBeenCalledOnceWith('gro');
    expect(cache).not.toHaveBeenCalled();
    expect(component.filteredResults).toEqual([{id: 100010, displayValue: 'GROWTH · Growth Equity'}]);
  }));

  it('shows a result\'s tag after its name in the list', fakeAsync(() => {
    spyOn(TestBed.inject(CacheService), 'findResults').and.returnValue(of([
      {id: 400120, displayValue: 'Blend 60/40', tag: 'Blend'}, {id: 100009, displayValue: 'SP500'}] as any));
    component.cacheName = 'accountCache';
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.dispatchEvent(new Event('focusin'));
    input.value = 'ble';
    input.dispatchEvent(new Event('input'));
    tick(500);
    fixture.detectChanges();

    const options = Array.from(document.querySelectorAll('mat-option')).map(o => o.textContent!.trim().replace(/\s+/g, ' '));
    expect(options).toEqual(['Blend 60/40Blend', 'SP500']);
    expect(document.querySelectorAll('mat-option .picker-tag').length).toBe(1);
  }));
});
