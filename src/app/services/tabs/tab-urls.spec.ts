/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {baseTabUrl, canCopyTab, copyNumber, copyTabUrl, segmentText} from './tab-urls';

describe('tab URLs', () => {
  it('writes a segment with its matrix parameters, as the router does', () => {
    expect(segmentText({path: 'pma-history'})).toBe('pma-history');
    expect(segmentText({path: 'pma-history', parameters: {}})).toBe('pma-history');
    expect(segmentText({path: 'pma-history', parameters: {copy: '2'}})).toBe('pma-history;copy=2');
  });

  it('numbers copies and finds the screen they copy', () => {
    expect(copyTabUrl('/home/pma/pma-history', 2)).toBe('/home/pma/pma-history;copy=2');
    expect(copyTabUrl('/home/pma/pma-history;copy=2', 3)).toBe('/home/pma/pma-history;copy=3');
    expect(baseTabUrl('/home/pma/pma-history;copy=12')).toBe('/home/pma/pma-history');
    expect(baseTabUrl('/home/pma/pma-history')).toBe('/home/pma/pma-history');
    expect(copyNumber('/home/pma/pma-history;copy=12')).toBe(12);
    expect(copyNumber('/home/pma/pma-history')).toBeUndefined();
  });

  it('offers copies of screens but not of Field, whose store is shared, or Main', () => {
    expect(canCopyTab('/home/pma/pma-history')).toBeTrue();
    expect(canCopyTab('/home/pma/attribution;copy=2')).toBeTrue();
    expect(canCopyTab('/home/pma/field')).toBeFalse();
    expect(canCopyTab('/home/pma/field;copy=2')).toBeFalse();
    expect(canCopyTab('/home')).toBeFalse();
  });
});
