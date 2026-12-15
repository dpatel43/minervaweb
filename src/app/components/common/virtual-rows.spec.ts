import {isSpacerRow, SpacerRow, VirtualRows} from './virtual-rows';

describe('VirtualRows', () => {
  interface Row { key: string; }

  const rows = (n: number): Row[] => Array.from({length: n}, (_, i) => ({key: 'r' + i}));
  const data = (v: VirtualRows<Row>) => v.rendered.filter(r => !isSpacerRow(r)) as Row[];
  const spacers = (v: VirtualRows<Row>) => v.rendered.filter(isSpacerRow) as SpacerRow[];

  /** A scroll box 330px high (about 13 rows of the default 26px), with no table inside to measure */
  function container(): HTMLElement {
    const el = document.createElement('div');
    el.style.height = '330px';
    el.style.overflow = 'auto';
    const inner = document.createElement('div');
    inner.style.height = 10000 * 26 + 'px';
    el.appendChild(inner);
    document.body.appendChild(el);
    return el;
  }

  let el: HTMLElement;
  afterEach(() => el?.remove());

  it('renders every row when there are few', () => {
    const v = new VirtualRows<Row>();
    v.attach(container());
    v.setRows(rows(30));
    expect(v.rendered.length).toBe(30);
    expect(spacers(v).length).toBe(0);
  });

  it('renders a window at the top with a spacer for the rest', () => {
    el = container();
    const v = new VirtualRows<Row>();
    v.attach(el);
    v.setRows(rows(10000));
    expect(data(v)[0].key).toBe('r0');
    expect(data(v).length).toBeLessThan(200);
    const [bottom] = spacers(v);
    expect(bottom.key).toBe('spacer-bottom');
    expect(bottom.height).toBe((10000 - data(v).length) * 26);
  });

  it('keeps the total height when scrolled to the middle', () => {
    el = container();
    const v = new VirtualRows<Row>();
    v.attach(el);
    v.setRows(rows(10000));
    el.scrollTop = 5000 * 26;
    v.refresh();
    const shown = data(v);
    expect(shown.map(r => r.key)).toContain('r5000');
    expect(shown.map(r => r.key)).toContain('r5009');
    const [top, bottom] = spacers(v);
    expect(top.height + bottom.height + shown.length * 26).toBe(10000 * 26);
    expect(top.height).toBe(v.windowStart * 26);
  });

  it('does not rebuild the window on a short scroll', () => {
    el = container();
    const v = new VirtualRows<Row>();
    v.attach(el);
    v.setRows(rows(10000));
    el.scrollTop = 3000 * 26;
    v.refresh();
    const before = v.rendered;
    el.scrollTop = 3005 * 26;
    v.refresh();
    expect(v.rendered).toBe(before);
  });

  it('scrolls a far row into the window', () => {
    el = container();
    const v = new VirtualRows<Row>();
    v.attach(el);
    v.setRows(rows(10000));
    v.scrollToIndex(9990);
    expect(data(v).map(r => r.key)).toContain('r9990');
    expect(spacers(v).map(s => s.key)).toEqual(['spacer-top']);
  });

  it('renders a first window without a container (hidden or not laid out yet)', () => {
    const v = new VirtualRows<Row>();
    v.setRows(rows(10000));
    expect(data(v)[0].key).toBe('r0');
    expect(data(v).length).toBeGreaterThan(50);
    v.setRows(null);
    expect(v.rendered).toEqual([]);
  });
});
