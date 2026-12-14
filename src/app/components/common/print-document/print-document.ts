/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/**
 * Prints a part of the page as a document of its own, without the app around it and the same in every theme. The browser's
 * print dialog can also save it as PDF, named after the title.
 */
export function printDocument(html: string, title: string, css: string): void {
  document.getElementById(FRAME_ID)?.remove();
  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.onload = () => {
    const target = frame.contentWindow!;
    // browsers differ in which document's title names the file
    const pageTitle = document.title;
    document.title = title;
    target.addEventListener('afterprint', () => {
      document.title = pageTitle;
      // not inside its own event
      setTimeout(() => frame.remove());
    });
    target.focus();
    target.print();
  };
  frame.srcdoc = printPage(html, title, css);
  document.body.appendChild(frame);
}

/** The whole page. html is markup the app rendered, so it is already safe; the title is text */
export function printPage(html: string, title: string, css: string): string {
  const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${css}</style></head><body>${html}</body></html>`;
}

const FRAME_ID = 'print-document';
