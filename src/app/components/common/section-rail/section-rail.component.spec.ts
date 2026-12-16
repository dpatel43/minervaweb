/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MineraCommonModule} from '../minera-common.module';
import {SectionRailComponent} from './section-rail.component';

describe('SectionRailComponent', () => {
  const KEY = 'sectionRailSpec.collapsed';
  let fixture: ComponentFixture<SectionRailComponent>;
  let rail: SectionRailComponent;

  const create = () => {
    fixture = TestBed.createComponent(SectionRailComponent);
    rail = fixture.componentInstance;
    rail.sections = [
      {section: 'main', name: 'Main', icon: 'bi-card-text', title: 'The account'},
      {section: 'blend', name: 'Blend', icon: 'bi-pie-chart', title: 'Versions and rebalances', count: 3}];
    rail.active = 'main';
    rail.label = 'Account sections';
    rail.storageKey = KEY;
    fixture.detectChanges();
  };
  const links = () => Array.from(fixture.nativeElement.querySelectorAll('.rail-links .rail-link')) as HTMLButtonElement[];

  beforeEach(async () => {
    localStorage.removeItem(KEY);
    await TestBed.configureTestingModule({imports: [MineraCommonModule]}).compileComponents();
  });

  afterEach(() => localStorage.removeItem(KEY));

  it('draws a link per section and marks the active one', () => {
    create();

    expect(links().map(l => l.querySelector('.rail-name')!.textContent!.trim())).toEqual(['Main', 'Blend']);
    expect(links()[0].querySelector('.rail-count')).toBeNull();
    expect(links()[1].querySelector('.rail-count')!.textContent!.trim()).toBe('3');
    expect(links()[0].classList).toContain('active');
    expect(links()[0].getAttribute('aria-current')).toBe('page');
    expect(links()[1].title).toBe('Versions and rebalances');
    expect(fixture.nativeElement.querySelector('nav').getAttribute('aria-label')).toBe('Account sections');
  });

  it('asks for another section, never for the one showing', () => {
    create();
    const picked: string[] = [];
    rail.select.subscribe((s: string) => picked.push(s));

    links()[0].click();
    links()[1].click();

    expect(picked).toEqual(['blend']);
  });

  it('collapses to icons and remembers it', () => {
    create();
    (fixture.nativeElement.querySelector('.rail-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('nav').classList).toContain('collapsed');
    expect(fixture.nativeElement.querySelector('.rail-links .rail-name')).toBeNull();
    expect(links()[1].getAttribute('aria-label')).toBe('Blend');
    expect(localStorage.getItem(KEY)).toBe('true');

    create();
    expect(rail.collapsed).toBeTrue();
  });
});
