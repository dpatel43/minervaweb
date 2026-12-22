/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {newSection, sectionKindsText, sectionToApi, unknownPlaceholders} from './report-template';

describe('report templates', () => {
  it('sends a section with its own kind settings only', () => {
    expect(sectionToApi({kind: 'TABLE', reportId: 7, reportName: 'X', reportType: 'HISTORY', text: 'left over', heading: ' '}))
      .toEqual({kind: 'TABLE', heading: undefined, reportId: 7, newPage: false});
    expect(sectionToApi({kind: 'CHART', reportId: 8, chartKind: 'EFFECTS', height: 'FULL', field: 'BaseTotalRor'}))
      .toEqual({kind: 'CHART', heading: undefined, reportId: 8, chartKind: 'EFFECTS', height: 'FULL', field: undefined});
    expect(newSection('CHART')).toEqual({kind: 'CHART', chartKind: 'GROWTH', height: 'HALF'});
  });

  it('counts kinds and finds unknown placeholders as the server does', () => {
    expect(sectionKindsText([{kind: 'COVER'}, {kind: 'TABLE'}, {kind: 'TEXT'}, {kind: 'TABLE'}])).toBe('Cover, Table ×2, Text');
    expect(unknownPlaceholders('{{ account.name }} {{endDat}} {{firm.name}}')).toEqual(['endDat']);
    expect(unknownPlaceholders(undefined)).toEqual([]);
  });
});
