/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ClassificationOption, groupLevels, outOfOrder, placeLevel, profileLevelLabel} from './profile';

const level = (classificationId: number, name: string, schemeId: number | null, levelNo: number | null): ClassificationOption => ({
  classificationId, alias: name.toUpperCase(), name, sourceType: schemeId ? 'MAPPED' : 'ATTRIBUTE', schemeId,
  schemeName: schemeId === 1 ? 'GICS' : schemeId === 10 ? 'SIC' : null, levelNo
});

const country = level(3, 'Country', null, null);
const sector = {...level(4, 'GICS Sector', 1, 1), alias: 'GICS'};
const group = level(5, 'GICS Industry Group', 1, 2);
const industry = level(6, 'GICS Industry', 1, 3);
const division = level(101, 'Division', 10, 1);

describe('profile levels', () => {
  it('groups the picker by attributes and scheme', () => {
    expect(groupLevels([country, sector, group, division]).map(g => [g.label, g.options.map(o => o.classificationId)]))
      .toEqual([['Security attributes', [3]], ['GICS', [4, 5]], ['SIC', [101]]]);
  });

  it('names a scheme level with its scheme unless the name already says it', () => {
    expect(profileLevelLabel(division)).toBe('SIC · Division');
    expect(profileLevelLabel(group)).toBe('GICS Industry Group');
    expect(profileLevelLabel(country)).toBe('Country');
  });

  it('puts a scheme level above the deeper levels of its scheme', () => {
    expect(placeLevel([country, sector, industry], group)).toBe(2);
    expect(placeLevel([industry, country], sector)).toBe(0);
    expect(placeLevel([country, sector], division)).toBe(2);
    expect(placeLevel([sector], country)).toBe(1);
  });

  it('flags two levels of one scheme out of order only', () => {
    expect(outOfOrder(industry, sector)).toBeTrue();
    expect(outOfOrder(sector, industry)).toBeFalse();
    expect(outOfOrder(industry, division)).toBeFalse();
    expect(outOfOrder(country, sector)).toBeFalse();
  });
});
