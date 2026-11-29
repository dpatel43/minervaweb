/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';

/** The response header the backend puts each request's trace id in (TraceIdResponseFilter) */
export const TRACE_ID_HEADER = 'X-Trace-Id';

/**
 * The trace id of the latest API call, success or failure, shown in the page footer. A user who reports a
 * problem quotes it, and it finds that request's log lines (Kibana app.traceId, Loki traceId) and its trace.
 */
@Injectable({
  providedIn: 'root'
})
export class TraceIdService {

  private readonly latest = new BehaviorSubject<string | null>(null);

  get latest$(): Observable<string | null> {
    return this.latest.asObservable();
  }

  /** Calls without the header (e.g. a static asset) keep the last id */
  record(traceId: string | null) {
    if (traceId) {
      this.latest.next(traceId);
    }
  }
}
