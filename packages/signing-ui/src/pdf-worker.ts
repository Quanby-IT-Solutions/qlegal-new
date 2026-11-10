/**
 * Where pdf.js loads its worker.
 *
 * The default is a file the host serves from its own origin. A Next app can
 * keep the vendored `public/pdf.worker.min.mjs`. Any other host passes the
 * URL of the worker it ships, matching the installed `pdfjs-dist`.
 */
export const DEFAULT_PDF_WORKER_SRC = "/pdf.worker.min.mjs"
