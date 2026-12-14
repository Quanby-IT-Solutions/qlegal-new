import { DOCX_MIME } from "./file-buckets"

/**
 * VD-28 — which uploaded files are turned into PDF, and how.
 *
 * Office documents and the listed images go to Gotenberg's LibreOffice route. DOCX and
 * images have an in-process fallback; the other Office types can only be converted by
 * Gotenberg and are refused when it cannot.
 */
export type UploadConversionKind = "office" | "docx" | "image"

const OFFICE_BY_EXTENSION: Readonly<Record<string, string>> = {
	doc: "application/msword",
	docx: DOCX_MIME,
	odt: "application/vnd.oasis.opendocument.text",
	rtf: "application/rtf",
	txt: "text/plain",
	xls: "application/vnd.ms-excel",
	xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	ods: "application/vnd.oasis.opendocument.spreadsheet",
	ppt: "application/vnd.ms-powerpoint",
	pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	odp: "application/vnd.oasis.opendocument.presentation",
}

const OFFICE_MIMES: ReadonlySet<string> = new Set([
	...Object.values(OFFICE_BY_EXTENSION),
	"application/x-rtf",
	"text/rtf",
])

const IMAGE_BY_EXTENSION: Readonly<Record<string, string>> = {
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	tif: "image/tiff",
	tiff: "image/tiff",
	bmp: "image/bmp",
	gif: "image/gif",
}

const IMAGE_MIMES: ReadonlySet<string> = new Set([
	"image/jpeg",
	"image/jpg",
	"image/png",
	"image/tiff",
	"image/bmp",
	"image/x-ms-bmp",
	"image/gif",
])

export function extensionOf(fileName: string): string {
	const dot = fileName.lastIndexOf(".")
	return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase()
}

/**
 * The type to judge an upload by. A phone or browser that does not know the type sends
 * `application/octet-stream` (or nothing); then the extension decides.
 */
export function effectiveUploadMime(mime: string, fileName: string): string {
	const m = (mime ?? "").trim().toLowerCase()
	if (m && m !== "application/octet-stream") return m
	const ext = extensionOf(fileName)
	return OFFICE_BY_EXTENSION[ext] ?? IMAGE_BY_EXTENSION[ext] ?? m
}

export function conversionKindOf(mime: string, fileName: string): UploadConversionKind | null {
	const m = effectiveUploadMime(mime, fileName)
	if (m === DOCX_MIME) return "docx"
	if (OFFICE_MIMES.has(m)) return "office"
	if (IMAGE_MIMES.has(m)) return "image"
	return null
}

/** Office types other than DOCX, which the documents bucket accepts only to convert. */
export function isConvertibleOfficeMime(mime: string): boolean {
	const m = mime.trim().toLowerCase()
	return OFFICE_MIMES.has(m) && m !== DOCX_MIME
}

/** The name sent to Gotenberg, with an extension LibreOffice recognises. */
export function conversionFileName(mime: string, fileName: string): string {
	if (extensionOf(fileName)) return fileName
	const m = effectiveUploadMime(mime, fileName)
	const ext =
		Object.entries(OFFICE_BY_EXTENSION).find(([, v]) => v === m)?.[0] ??
		Object.entries(IMAGE_BY_EXTENSION).find(([, v]) => v === m)?.[0]
	return ext ? `${fileName || "document"}.${ext}` : fileName || "document"
}

export function pdfNameFor(fileName: string): string {
	const dot = fileName.lastIndexOf(".")
	const stem = dot > 0 ? fileName.slice(0, dot) : fileName
	return `${stem || "document"}.pdf`
}

export const OFFICE_CONVERSION_UNAVAILABLE_MESSAGE =
	"This kind of Office file can't be converted to PDF right now. Save it as a PDF or a Word document (.docx) and upload it again."
