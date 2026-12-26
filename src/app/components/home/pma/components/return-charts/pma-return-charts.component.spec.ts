/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {niceDomain, PmaReturnChartsComponent, ReturnNode} from './pma-return-charts.component';

const periods = [
  {key: '1D', label: '1 Day'},
  {key: 'MTD', label: 'Month to Date'},
  {key: 'YTD', label: 'Year to Date'}
];

function node(name: string, values: Record<string, number>, children: ReturnNode[] = []): ReturnNode {
  const accountValues = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, {BaseTotalRor: v}]));
  return {name, pmaExportRow: {accountValues}, children};
}

describe('niceDomain', () => {
  it('rounds out to clean ticks and always includes zero', () => {
    const {lo, hi, step} = niceDomain(-0.013, 0.052);
    expect(step).toBeCloseTo(0.02, 10);
    expect(lo).toBeCloseTo(-0.02, 10);
    expect(hi).toBeCloseTo(0.06, 10);
  });

  it('handles a flat series', () => {
    const {lo, hi} = niceDomain(0, 0);
    expect(hi).toBeGreaterThan(lo);
  });
});

describe('PmaReturnChartsComponent', () => {
  let component: PmaReturnChartsComponent;
  let fixture: ComponentFixture<PmaReturnChartsComponent>;

  const us = node('US Large Cap', {'1D': -0.023, MTD: 0.004, YTD: -0.022});
  const intl = node('International', {'1D': 0.008, MTD: 0.020, YTD: 0.034});
  const equities = node('Equities', {'1D': 0.052, MTD: 0.010, YTD: -0.013}, [us, intl]);
  const cash = node('Cash', {'1D': -0.020, MTD: 0.003, YTD: 0.002});
  const total = node('Total Portfolio', {'1D': -0.025, MTD: 0.011, YTD: 0.016}, [equities, cash]);

  beforeEach(async () => {
    await TestBed.configureTestingModule({declarations: [PmaReturnChartsComponent]}).compileComponents();
    fixture = TestBed.createComponent(PmaReturnChartsComponent);
    component = fixture.componentInstance;
    component.periods = periods;
    component.period = 'YTD';
  });

  function render(row: ReturnNode, parent: ReturnNode | null = null) {
    component.row = row;
    component.parent = parent;
    component.ngOnChanges();
    fixture.detectChanges();
  }

  it('draws one column per period, coloured by sign, labelling only the extremes', () => {
    render(equities);
    expect(component.columns.map(c => c.key)).toEqual(['1D', 'MTD', 'YTD']);
    expect(component.columns.map(c => c.negative)).toEqual([false, false, true]);
    expect(component.columns.filter(c => c.showLabel).map(c => c.key)).toEqual(['1D', 'YTD']);
    expect(fixture.nativeElement.querySelectorAll('g.column path.bar.negative').length).toBe(1);
  });

  it('compares a parent row\'s segments, ranked largest first', () => {
    render(equities);
    expect(component.segmentContainer).toBe(equities);
    expect(component.segments.map(s => s.name)).toEqual(['International', 'US Large Cap']);
    expect(component.segments.some(s => s.emphasised)).toBeFalse();
  });

  it('compares a leaf row with its siblings and emphasises it', () => {
    render(cash, total);
    expect(component.segmentContainer).toBe(total);
    expect(component.segments.map(s => s.name)).toEqual(['Cash', 'Equities']);
    expect(component.segments.find(s => s.emphasised)?.name).toBe('Cash');
  });

  describe('another return than the total', () => {
    // the Summary's Return picker: Net of Fee is only on the Total row, income on every row
    const withNet = (name: string, net: Record<string, number> | null, income: Record<string, number>, children: ReturnNode[] = []) => {
      const accountValues: any = {};
      for (const p of periods) {
        accountValues[p.key] = {BaseTotalRor: 0.01, NetOfFeeTotalRor: net ? net[p.key] : null, CompositeIncomeTotalRor: income[p.key]};
      }
      return {name, pmaExportRow: {accountValues}, children} as ReturnNode;
    };
    const stocks = withNet('Equity', null, {'1D': 0.001, MTD: 0.002, YTD: 0.003});
    const bills = withNet('Cash', null, {'1D': 0.0, MTD: 0.0005, YTD: 0.001});
    const account = withNet('Total', {'1D': 0.004, MTD: 0.019, YTD: 0.0191}, {'1D': 0.0008, MTD: 0.0015, YTD: 0.002},
      [stocks, bills]);

    it('charts the field it is given and names it in the titles', () => {
      component.field = 'CompositeIncomeTotalRor';
      component.returnLabel = 'Income';
      render(account);
      expect(component.columns.map(c => c.value)).toEqual([0.0008, 0.0015, 0.002]);
      expect(component.segments.map(s => s.value)).toEqual([0.003, 0.001]);
      const titles = Array.from(fixture.nativeElement.querySelectorAll('.chart-title') as NodeListOf<HTMLElement>)
        .map(t => t.textContent.trim());
      expect(titles).toEqual(['Income returns by period (%)', 'Segment income returns (%), Year to Date']);
    });

    it('says so when no segment has the return, instead of drawing empty bars', () => {
      component.field = 'NetOfFeeTotalRor';
      component.returnLabel = 'Net of Fee';
      render(account);
      expect(component.columns.map(c => c.value)).toEqual([0.004, 0.019, 0.0191]);
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('No segment within Total has net of fee returns.');
      expect(fixture.nativeElement.querySelectorAll('g.segment').length).toBe(0);
    });

    it('says so when the selected row has none, instead of an empty plot', () => {
      component.field = 'NetOfFeeTotalRor';
      component.returnLabel = 'Net of Fee';
      render(stocks, account);
      expect(fixture.nativeElement.textContent).toContain('Equity has no net of fee returns.');
      expect(fixture.nativeElement.querySelectorAll('g.column').length).toBe(0);
    });

    it('charts the total return by default', () => {
      render(account);
      expect(component.columns.map(c => c.value)).toEqual([0.01, 0.01, 0.01]);
      expect((fixture.nativeElement.querySelector('.chart-title') as HTMLElement).textContent.trim()).toBe('Returns by period (%)');
    });
  });

  describe('with a benchmark', () => {
    const withBench = (name: string, values: Record<string, number>, bench: Record<string, number>,
                       children: ReturnNode[] = []): ReturnNode => {
      const n = node(name, values, children);
      n.pmaExportRow.benchmarkValues = Object.fromEntries(Object.entries(bench).map(([k, v]) => [k, {BaseTotalRor: v}]));
      return n;
    };
    const stocks = withBench('Equity', {'1D': 0.01, MTD: 0.02, YTD: 0.05}, {'1D': 0.012, MTD: -0.01, YTD: 0.04});
    const bonds = withBench('Fixed Income', {'1D': 0.001, MTD: 0.002, YTD: 0.01}, {}); // the benchmark doesn't hold it
    const portfolio = withBench('Total', {'1D': 0.008, MTD: 0.015, YTD: 0.04}, {'1D': 0.009, MTD: -0.08, YTD: 0.03},
      [bonds, stocks]);

    it('draws the benchmark\'s column beside each period\'s, outlined, with the legend', () => {
      render(portfolio);
      expect(component.withBenchmark).toBeTrue();
      expect(component.columns.map(c => c.bench)).toEqual([0.009, -0.08, 0.03]);
      expect(fixture.nativeElement.querySelectorAll('g.column path.bar.bench').length).toBe(3);
      expect(fixture.nativeElement.querySelectorAll('g.column path.bar.bench.negative').length).toBe(1);
      expect(fixture.nativeElement.querySelector('.chart-legend').textContent).toContain('Benchmark');
      // the axis takes in the benchmark's values too
      expect(component.ticks[0].label).toContain('0.1');
    });

    it('puts a value label past the further column of the pair, clear of the benchmark\'s', () => {
      render(portfolio);
      // 1D: portfolio 0.008 is the minimum; the benchmark 0.009 is taller, so the label goes above it
      const oneDay = component.columns[0];
      expect(oneDay.showLabel).toBeTrue();
      const benchTop = Math.min(...oneDay.benchPath.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
      expect(oneDay.labelY).toBeCloseTo(benchTop - 5, 5);
      // YTD: the maximum, with a lower benchmark: the label stays on the portfolio's column
      const ytd = component.columns[2];
      const top = Math.min(...ytd.path.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
      expect(ytd.labelY).toBeCloseTo(top - 5, 5);
    });

    it('puts a negative value label under a deeper benchmark column', () => {
      const deep = withBench('Total', {'1D': -0.015, MTD: 0.02, YTD: 0.01}, {'1D': -0.018, MTD: 0.01, YTD: 0.01});
      render(deep);
      const c = component.columns[0];
      expect(c.showLabel).toBeTrue();
      const benchBottom = Math.max(...c.benchPath.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
      expect(c.labelY).toBeCloseTo(benchBottom + 12, 5);
    });

    it('gives each period\'s tooltip both returns and the difference', () => {
      render(portfolio);
      const ytd = component.columns[2];
      expect(ytd.tip.map(l => l.name)).toEqual(['Portfolio', 'Benchmark', 'Difference']);
      expect(ytd.tip[2].display).toBe('0.010');
      expect(ytd.aria).toBe('Portfolio 0.040, Benchmark 0.030, Difference 0.010');
    });

    it('puts the benchmark\'s bar under each segment\'s, still ranked by the portfolio', () => {
      render(portfolio);
      expect(component.segments.map(s => s.name)).toEqual(['Equity', 'Fixed Income']);
      expect(component.segments.map(s => s.bench)).toEqual([0.04, null]);
      expect(fixture.nativeElement.querySelectorAll('g.segment path.bar.bench').length).toBe(1);
      expect(fixture.nativeElement.querySelectorAll('g.segment text.value.bench').length).toBe(1);
      expect(component.segments[1].tip.map(l => l.name)).toEqual(['Portfolio', 'Benchmark']);
      expect(component.segments[1].tip[1].display).toBe('No value');
    });

    it('charts a row the benchmark doesn\'t hold against its siblings\' benchmark returns', () => {
      render(bonds, portfolio);
      expect(component.withBenchmark).toBeTrue();
      expect(component.columns.every(c => c.bench === null && !c.benchPath)).toBeTrue();
      // one column, centred in its band, as without a benchmark
      const bar = fixture.nativeElement.querySelector('g.column path.bar') as SVGPathElement;
      const box = bar.getBBox();
      const c = component.columns[0];
      expect(box.x + box.width / 2).toBeCloseTo(c.bandX + c.bandWidth / 2, 0);
    });

    it('looks as before without benchmark values', () => {
      render(total);
      expect(component.withBenchmark).toBeFalse();
      expect(fixture.nativeElement.querySelector('.chart-legend')).toBeNull();
      expect(fixture.nativeElement.querySelectorAll('path.bar.bench').length).toBe(0);
      expect(component.columns[0].tip).toEqual([{display: '(0.025)', negative: true}]);
    });
  });

  it('shows an empty state for a leaf without a parent', () => {
    render(cash, null);
    expect(component.segments.length).toBe(0);
    expect(fixture.nativeElement.querySelector('.chart-empty').textContent).toContain('Cash has no segments');
  });

  it('asks for a new period when a column is selected', () => {
    render(total);
    const emitted: string[] = [];
    component.periodChange.subscribe((k: string) => emitted.push(k));
    component.selectPeriod('MTD');
    component.selectPeriod('YTD'); // already shown: no event
    expect(emitted).toEqual(['MTD']);
  });

  it('stacks multi-line period labels, such as start and end date, and grows to fit them', () => {
    const before = component.periodHeight;
    component.periods = periods.map(p => ({...p, axisLines: ['Aug 1', 'Aug 31']}));
    render(total);
    expect(component.periodHeight).toBe(before + 12);
    const labels = [...fixture.nativeElement.querySelectorAll('text.period')].map((t: Element) => t.textContent.trim());
    expect(labels.slice(0, 2)).toEqual(['Aug 1', 'Aug 31']);
  });

  it('can be collapsed to a toolbar, and remembers that', () => {
    localStorage.removeItem('pmaReturnCharts.collapsed');
    render(total);
    expect(fixture.nativeElement.querySelectorAll('section.chart').length).toBe(2);

    (fixture.nativeElement.querySelector('.charts-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('section.chart').length).toBe(0);
    expect(fixture.nativeElement.querySelector('.charts-toolbar').textContent).toContain('Total Portfolio');
    expect(localStorage.getItem('pmaReturnCharts.collapsed')).toBe('true');

    component.toggleCollapsed();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('section.chart').length).toBe(2);
    localStorage.removeItem('pmaReturnCharts.collapsed');
  });

  it('labels every n-th period, counting back from the latest, when periods are crowded', () => {
    component.periods = Array.from({length: 24}, (_, i) => ({key: 'p' + i, label: 'Period ' + i, short: 'Mon ' + i}));
    component.width = 300;
    render(total);
    const shown = component.columns.filter(c => c.showPeriod);
    expect(shown.length).toBeLessThan(24);
    expect(shown[shown.length - 1].key).toBe('p23');
    expect(shown[0].lines).toEqual([jasmine.stringMatching(/^Mon /)]);
  });
});
