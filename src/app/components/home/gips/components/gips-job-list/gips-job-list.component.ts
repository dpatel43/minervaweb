/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Input} from '@angular/core';
import {GipsJob, isActive} from '../../data/gips';
import {JobFollower} from '../../services/job-follower';

/** The jobs of a {@link JobFollower}: how far each one is, why it stopped, and Cancel and Resume */
@Component({
  selector: 'app-gips-job-list',
  templateUrl: './gips-job-list.component.html',
  styleUrls: ['./gips-job-list.component.css'],
  standalone: false
})
export class GipsJobListComponent {
  @Input({required: true}) follower!: JobFollower;
  /** Whether jobs can match the accounts again: a composite's can */
  @Input() showRematch = true;

  isActive(job: GipsJob): boolean {
    return isActive(job);
  }

  percent(job: GipsJob): number {
    return job.monthsTotal ? Math.round(100 * job.monthsDone / job.monthsTotal) : 0;
  }

  trackJob(_: number, job: GipsJob): number {
    return job.jobId;
  }
}
