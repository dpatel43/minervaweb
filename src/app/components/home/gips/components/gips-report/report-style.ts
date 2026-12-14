/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** How the report looks on paper; the screen has its own styles, which follow the theme */
export const REPORT_PRINT_CSS = `
@page { size: landscape; margin: 14mm 12mm 16mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt Roboto, Arial, sans-serif; color: #5f6b7a; } }
* { box-sizing: border-box; }
body { margin: 0; font: 9pt/1.4 Roboto, "Helvetica Neue", Arial, sans-serif; color: #1e2733; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 15pt; margin: 0; color: #1f3a5f; }
h2 { font-size: 9pt; margin: 0 0 1pt; color: #1f3a5f; }
.report-sub { margin: 1pt 0 8pt; color: #5f6b7a; }
table { width: 100%; border-collapse: collapse; margin-bottom: 10pt; }
thead { display: table-header-group; }
th { text-align: left; vertical-align: bottom; background: #e6ecf4; color: #22385a; font-size: 8pt; border-bottom: 1pt solid #1f3a5f; }
th, td { padding: 3pt 5pt; }
td { border-bottom: .5pt solid #d8dee6; white-space: nowrap; }
tr { break-inside: avoid; }
.num { text-align: right; }
.break-row td { text-align: center; white-space: normal; background: #f3f5f8; color: #5f6b7a; font-style: italic; }
.benchmark-name { font-size: 7pt; color: #5f6b7a; }
.disclosure { margin-bottom: 6pt; break-inside: avoid; }
.disclosure p { margin: 0; white-space: pre-line; }
.draft-mark { color: #c0392b; font-weight: 700; border: 1.5pt solid #c0392b; padding: 2pt 6pt; display: inline-block; margin-bottom: 6pt; }
.draft-paper::after { content: "DRAFT"; position: fixed; top: 35%; left: 0; right: 0; text-align: center; font-size: 130pt; font-weight: 700; color: rgba(192, 57, 43, .10); transform: rotate(-20deg); pointer-events: none; }
`;
