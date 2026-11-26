import { BadRequestException } from "@nestjs/common"
import { open } from "node:fs/promises"

import { DM_ATTACHMENT_TYPE_MESSAGE, DOCX_MIME } from "./file-buckets"

export type SniffedDocumentMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp"

/**
 * The file's real type from its first bytes, never from the client's `Content-Type` (T-007
 * review). Knows the four types a commission certificate may be; anything else is `null`.
 */
export function sniffDocumentMime(head: Uint8Array): SniffedDocumentMime | null {
	const ascii = (start: number, end: number) => String.fromCharCode(...head.subarray(start, end))
	if (head.length >= 5 && ascii(0, 5) === "%PDF-") return "application/pdf"
	if (
		head.length >= 8 &&
		[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => head[i] === byte)
	) {
		return "image/png"
	}
	if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
		return "image/jpeg"
	}
	if (head.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp"
	return null
}

export const COMMISSION_CERTIFICATE_TYPE_MESSAGE =
	"Commission certificates must be a PDF, PNG, JPG, or WEBP file"

/** The first bytes of an upload's temp file (enough for every signature sniffed here). */
export async function readUploadHead(path: string, length = 16): Promise<Uint8Array> {
	const handle = await open(path, "r")
	try {
		const buffer = Buffer.alloc(length)
		const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
		return buffer.subarray(0, bytesRead)
	} finally {
		await handle.close()
	}
}

/**
 * Reads the multer temp file's first bytes and returns the file with its sniffed MIME, so
 * storage and the `file_objects` row record what the bytes are. Refuses anything else.
 */
export async function withSniffedCommissionCertificateMime(
	file: Express.Multer.File
): Promise<Express.Multer.File> {
	const head = await readUploadHead(file.path)
	const mimetype = sniffDocumentMime(head)
	if (!mimetype) throw new BadRequestException(COMMISSION_CERTIFICATE_TYPE_MESSAGE)
	return { ...file, mimetype }
}

export type SniffedDmAttachmentMime =
	| SniffedDocumentMime
	| "image/gif"
	| "image/bmp"
	| typeof DOCX_MIME

/**
 * T-013: a QChat attachment's real type from its first bytes. PDF, PNG, JPEG, WEBP, GIF and BMP
 * are known by their signatures. A DOCX is a ZIP, so a ZIP counts as one only when the client
 * also called it a DOCX (by type or name). Anything else, SVG and HTML included, is `null`.
 */
export function sniffDmAttachmentMime(
	head: Uint8Array,
	declared: { mime?: string | null; fileName?: string | null } = {}
): SniffedDmAttachmentMime | null {
	const document = sniffDocumentMime(head)
	if (document) return document
	const ascii = (start: number, end: number) => String.fromCharCode(...head.subarray(start, end))
	if (head.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image/gif"
	// "BM", then a file size, then four reserved bytes that are zero in every real bitmap.
	if (head.length >= 10 && ascii(0, 2) === "BM" && [6, 7, 8, 9].every(i => head[i] === 0)) {
		return "image/bmp"
	}
	if (head.length >= 4 && [0x50, 0x4b, 0x03, 0x04].every((byte, i) => head[i] === byte)) {
		const saysDocx =
			declared.mime?.toLowerCase() === DOCX_MIME || /\.docx$/i.test(declared.fileName ?? "")
		return saysDocx ? DOCX_MIME : null
	}
	return null
}

/**
 * T-013: returns the QChat upload with the MIME its bytes show (never the client's word for it),
 * or refuses it. The purpose allow-list then checks the sniffed type.
 */
export async function withSniffedDmAttachmentMime(
	file: Express.Multer.File
): Promise<Express.Multer.File> {
	const head = await readUploadHead(file.path)
	const mimetype = sniffDmAttachmentMime(head, { mime: file.mimetype, fileName: file.originalname })
	if (!mimetype) throw new BadRequestException(DM_ATTACHMENT_TYPE_MESSAGE)
	return { ...file, mimetype }
}
