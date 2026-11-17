import { BadRequestException } from "@nestjs/common"
import { open } from "node:fs/promises"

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

/**
 * Reads the multer temp file's first bytes and returns the file with its sniffed MIME, so
 * storage and the `file_objects` row record what the bytes are. Refuses anything else.
 */
export async function withSniffedCommissionCertificateMime(
	file: Express.Multer.File
): Promise<Express.Multer.File> {
	const handle = await open(file.path, "r")
	let head: Uint8Array
	try {
		const buffer = Buffer.alloc(16)
		const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0)
		head = buffer.subarray(0, bytesRead)
	} finally {
		await handle.close()
	}
	const mimetype = sniffDocumentMime(head)
	if (!mimetype) throw new BadRequestException(COMMISSION_CERTIFICATE_TYPE_MESSAGE)
	return { ...file, mimetype }
}
