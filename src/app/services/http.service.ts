/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable, OnInit} from '@angular/core';
import {HttpClient, HttpContext, HttpHeaders, HttpParams} from "@angular/common/http";
import {Observable} from "rxjs";
import {environment} from "../../environments/environment";

const JSON_CONTENT_TYPE = "application/json";
//const MULTIPART_CONTENT_TYPE = "application/octet-stream";
const MULTIPART_CONTENT_TYPE = 'multipart/form-data';

@Injectable({
  providedIn: 'root'
})
export class HttpService implements OnInit {

  private apiServer: string | undefined;

  constructor(private http: HttpClient) {
    console.log((window as any).__env);
    this.apiServer = environment.apiServer;
    if ((window as any).__env) {
      this.apiServer = (window as any).__env?.apiServer;
    } else {
      console.error("Missing apiServer property");
    }
  }

  private createRequestHeader(contentType: string) {
    let headers = new HttpHeaders({
      "Content-Type": contentType
    });

    return headers;
  }

  /** context: e.g. ownErrorHandling() from api-error.ts when the caller shows its own error */
  public get(url: string, params? : HttpParams, context?: HttpContext) : Observable<any> {
    const requestOptions = this.createRequestHeader(JSON_CONTENT_TYPE);
    return this.http.get(this.getURL(url), { headers: requestOptions, params: params, context });
  }

  getURL(baseUrl: string) {
    console.log("API Server: " + this.apiServer);
    return this.apiServer + baseUrl;
  }

  public put(url: string, body: any, context?: HttpContext): Observable<any> {
    const requestOptions = this.createRequestHeader(JSON_CONTENT_TYPE);
    return this.http.put(this.getURL(url), body, {headers: requestOptions, context});
  }

  public post(url: string, body: any, context?: HttpContext) : Observable<any> {
    const requestOptions = this.createRequestHeader(JSON_CONTENT_TYPE);
    return this.http.post(this.getURL(url), body, { headers: requestOptions, context });
  }

  public delete(url: string, context?: HttpContext): Observable<any> {
    return this.http.delete(this.getURL(url), {context});
  }

  /** context: e.g. ownErrorHandling() from api-error.ts when the caller shows its own error */
  public multipart(url: string, formData: FormData, context?: HttpContext): Observable<any> {
   // const requestOptions = this.createRequestHeader(JSON_CONTENT_TYPE);
    return this.http.post(this.getURL(url), formData, { headers: new HttpHeaders({ Accept: 'application/json' }), context });
  }

  /** A text download, e.g. a CSV file, with the signed-in user's token like any call */
  public getText(url: string, context?: HttpContext): Observable<string> {
    return this.http.get(this.getURL(url), { responseType: 'text', context });
  }

  /** A file download (PDF, Excel, an image) as a Blob, with the signed-in user's token like any call */
  public getBlob(url: string, context?: HttpContext): Observable<Blob> {
    return this.http.get(this.getURL(url), { responseType: 'blob', context });
  }

  /** A POST answered with a file or an image (e.g. a chart preview PNG) as a Blob */
  public postBlob(url: string, body: any, context?: HttpContext): Observable<Blob> {
    const requestOptions = this.createRequestHeader(JSON_CONTENT_TYPE);
    return this.http.post(this.getURL(url), body, { headers: requestOptions, responseType: 'blob', context });
  }

  ngOnInit(): void {
  }

}
