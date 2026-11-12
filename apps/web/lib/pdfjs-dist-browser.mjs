/**
 * pdfjs-dist 5.4.296 for react-pdf. Webpack cannot wrap that package's
 * `pdf.mjs` (Object.defineProperty on a non-object), so the browser loads the
 * file copied to `public/` by `scripts/sync-signing-ui-pdf-worker.mjs`.
 */
const pdfjs = await import(
	/* webpackIgnore: true */
	"/pdfjs-5.4.296.min.mjs"
)

export const AnnotationLayer = pdfjs.AnnotationLayer
export const AnnotationMode = pdfjs.AnnotationMode
export const getDocument = pdfjs.getDocument
export const GlobalWorkerOptions = pdfjs.GlobalWorkerOptions
export const PDFDataRangeTransport = pdfjs.PDFDataRangeTransport
export const TextLayer = pdfjs.TextLayer
