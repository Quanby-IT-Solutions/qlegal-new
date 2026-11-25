/**
 * T-013: response headers for files streamed from (or signed for) `GET /v1/files/:id`.
 *
 * - Raster images and PDF (and audio/video, which recordings play from this route) are
 *   `inline` by default and `attachment` when the caller asks for a download (`?download=1`).
 * - Anything else (DOCX, legacy SVG, unknown types) is always `attachment`, so a browser saves
 *   it instead of rendering it on the API origin.
 * - Both carry an RFC 5987 file name: an ASCII `filename=` fallback plus UTF-8 `filename*=`.
 * - Every response except a PDF carries a sandbox CSP: an SVG or HTML body opened directly can't
 *   run script. PDFs are left out because Chrome and Firefox refuse to render a PDF under a CSP
 *   `sandbox`, which would break opening a PDF in a new tab.
 */

const RASTER_IMAGE_MIMES = new Set([
	"image/png",
	"image/jpeg",
	"image/jpg",
	"image/gif",
	"image/webp",
	"image/bmp",
])

export const FILE_RESPONSE_CSP =
	"default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox"

const EXTENSION_BY_MIME: Record<string, string> = {
	"application/pdf": "pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/jpg": "jpg",
	"image/gif": "gif",
	"image/webp": "webp",
	"image/bmp": "bmp",
	"video/mp4": "mp4",
	"video/webm": "webm",
	"audio/webm": "webm",
	"audio/mpeg": "mp3",
}

/** Lower-cased MIME without parameters (`image/PNG; x=y` → `image/png`). */
export function normalizeMime(mime: string | null | undefined): string {
	return (mime ?? "").split(";")[0]!.trim().toLowerCase()
}

/** `image/jpg` is not a registered type; browsers expect `image/jpeg`. */
export function canonicalContentType(contentType: string): string {
	return normalizeMime(contentType) === "image/jpg" ? "image/jpeg" : contentType
}

export function isPdfMime(mime: string | null | undefined): boolean {
	return normalizeMime(mime) === "application/pdf"
}

/** Types a browser shows without running anything: raster images, PDF, audio and video. */
export function isInlineSafeMime(mime: string | null | undefined): boolean {
	const m = normalizeMime(mime)
	return (
		RASTER_IMAGE_MIMES.has(m) ||
		m === "application/pdf" ||
		m.startsWith("video/") ||
		m.startsWith("audio/")
	)
}

/** ASCII-only name for the quoted `filename=` parameter (no quotes, slashes or controls). */
function asciiFileName(name: string): string {
	const cleaned = name
		.normalize("NFKD")
		.replace(/[^\x20-\x7e]/g, "")
		.replace(/["\\/;%]/g, "_")
		.replace(/\s+/g, " ")
		.trim()
	return cleaned.replace(/^\.+/, "") || "download"
}

/** RFC 5987 value for `filename*=` (UTF-8, percent-encoded). */
function encodeRfc5987(name: string): string {
	return encodeURIComponent(name).replace(
		/['()*]/g,
		ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
	)
}

/** `inline|attachment; filename="…"; filename*=UTF-8''…`, safe for any input name. */
export function contentDisposition(kind: "inline" | "attachment", fileName: string): string {
	const base =
		fileName
			.replace(/^.*[/\\]/, "")
			.replace(/[\u0000-\u001f\u007f]/g, "")
			.trim()
			.slice(0, 200) || "download"
	return `${kind}; filename="${asciiFileName(base)}"; filename*=UTF-8''${encodeRfc5987(base)}`
}

/** `inline` for a type shown in place unless a download was asked for; else `attachment`. */
export function dispositionKind(
	contentType: string | null | undefined,
	opts: { download?: boolean } = {}
): "inline" | "attachment" {
	return isInlineSafeMime(contentType) && !opts.download ? "inline" : "attachment"
}

/**
 * The file name a download should carry: the storage key's last segment, without a compression
 * `.original` suffix, and with the extension its MIME implies (a restored `photo.pdf` is a
 * `photo.png` again). Falls back to `file-<id>.<ext>`.
 */
export function downloadFileName(args: {
	s3Key?: string | null
	mime?: string | null
	fileId: string
}): string {
	const ext = EXTENSION_BY_MIME[normalizeMime(args.mime)]
	const last =
		(args.s3Key ?? "")
			.split("/")
			.pop()
			?.replace(/\.original$/, "") ?? ""
	const stem = last.replace(/\.[A-Za-z0-9]{1,8}$/, "")
	const current = /\.([A-Za-z0-9]{1,8})$/.exec(last)?.[1]?.toLowerCase()
	if (!last || !stem) return ext ? `file-${args.fileId}.${ext}` : `file-${args.fileId}`
	if (!ext || current === ext || (ext === "jpg" && current === "jpeg")) return last
	return `${stem}.${ext}`
}

/** Headers for a file body streamed from the API (see the file comment for the rules). */
export function fileResponseHeaders(args: {
	contentType: string
	fileName: string
	download?: boolean
}): Record<string, string> {
	const headers: Record<string, string> = {
		"Content-Type": canonicalContentType(args.contentType),
		"X-Content-Type-Options": "nosniff",
		"Content-Disposition": contentDisposition(
			dispositionKind(args.contentType, { download: args.download }),
			args.fileName
		),
	}
	if (!isPdfMime(args.contentType)) {
		headers["Content-Security-Policy"] = FILE_RESPONSE_CSP
	}
	return headers
}

/**
 * Presigned-GET overrides: the stored MIME as the response type (a forced `video/mp4` for
 * recordings wins), and the same disposition rule as the streamed route.
 */
export function signedUrlResponseOverrides(args: {
	mime: string | null | undefined
	forcedContentType?: string
	fileName: string
}): { responseContentType?: string; responseContentDisposition: string } {
	const stored = normalizeMime(args.mime)
	const contentType = args.forcedContentType ?? (stored ? canonicalContentType(stored) : undefined)
	return {
		...(contentType ? { responseContentType: contentType } : {}),
		responseContentDisposition: contentDisposition(dispositionKind(contentType), args.fileName),
	}
}
