/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component} from '@angular/core';

@Component({
  selector: 'app-reports',
  template: '<div class="main-content"><router-outlet></router-outlet></div>',
  // like OpsComponent: the shell passes the page height on, so the tables scroll inside their cards
  styles: [':host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }'],
  standalone: false
})
export class ReportsComponent {
}
