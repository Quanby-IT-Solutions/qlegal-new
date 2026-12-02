/**
 * pdf.js worker for `@repo/signing-ui` (pdfjs-dist 5.4.296).
 *
 * The web app's own viewer keeps pdf.js 6.x at `/pdf.worker.min.mjs`.
 * `scripts/sync-signing-ui-pdf-worker.mjs` copies this file from signing-ui's
 * pdfjs-dist during predev and prebuild.
 */
export const QSIGN_PDF_WORKER_SRC = "/pdf.worker-5.4.296.min.mjs"
