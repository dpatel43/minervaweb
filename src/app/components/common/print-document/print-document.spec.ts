/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {printPage} from './print-document';

describe('printPage', () => {
  it('makes a page of its own, with the title as text', () => {
    const page = new DOMParser().parseFromString(printPage('<p>Body</p>', 'A & <b>B</b>', 'p {color: red}'), 'text/html');
    expect(page.title).toBe('A & <b>B</b>');
    expect(page.body.innerHTML).toBe('<p>Body</p>');
    expect(page.querySelector('style')!.textContent).toBe('p {color: red}');
  });
});
