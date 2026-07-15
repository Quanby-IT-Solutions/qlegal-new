import { env } from "@/env"

/** Keep in sync with `DM_ATTACHMENT_MAX_BYTES` in apps/backend file-buckets.ts */
export const DM_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

const ALLOWED_MIME = new Set([
	"application/pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"image/jpeg",
	"image/jpg",
	"image/png",
	"image/gif",
	"image/webp",
	"image/bmp",
])

function guessMimeFromName(name: string): string | null {
	const lower = name.toLowerCase()
	if (lower.endsWith(".pdf")) return "application/pdf"
	if (lower.endsWith(".docx")) {
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	}
	if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg"
	if (lower.endsWith(".png")) return "image/png"
	if (lower.endsWith(".gif")) return "image/gif"
	if (lower.endsWith(".webp")) return "image/webp"
	if (lower.endsWith(".bmp")) return "image/bmp"
	return null
}

export function validateDmAttachmentFile(file: File): string | null {
	const mime = (file.type || guessMimeFromName(file.name) || "").toLowerCase()
	if (!mime || !ALLOWED_MIME.has(mime)) {
		return "Only images, PDF, and DOCX files are allowed."
	}
	if (file.size <= 0) return "File is empty."
	if (file.size > DM_ATTACHMENT_MAX_BYTES) {
		return "Attachment must be 10MB or smaller."
	}
	return null
}

export function isDmImageAttachment(fileName: string, mime?: string | null): boolean {
	if (mime?.toLowerCase().startsWith("image/")) return true
	return /\.(png|jpe?g|gif|webp|bmp)$/i.test(fileName)
}

export function fileObjectIdFromDmFileUrl(fileUrl: string | null | undefined): string | null {
	if (!fileUrl) return null
	try {
		const parsed = new URL(fileUrl)
		const match = parsed.pathname.match(/\/v1\/files\/([^/]+)/)
		return match?.[1] ? decodeURIComponent(match[1]) : null
	} catch {
		const match = fileUrl.match(/\/v1\/files\/([^/?#]+)/)
		return match?.[1] ? decodeURIComponent(match[1]) : null
	}
}

export function dmFileUrlFromObjectId(fileObjectId: string): string {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	return `${base}/v1/files/${encodeURIComponent(fileObjectId)}`
}

async function readUploadErrorMessage(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as {
			message?: string | string[]
			error?: { message?: string | string[] }
		}
		const nested = body.error?.message
		if (typeof nested === "string" && nested.trim()) return nested.trim()
		if (Array.isArray(nested) && nested.length > 0) return nested.join(", ")
		if (typeof body.message === "string" && body.message.trim()) return body.message.trim()
		if (Array.isArray(body.message) && body.message.length > 0) return body.message.join(", ")
	} catch {
		/* ignore */
	}
	return `Upload failed (${res.status})`
}

export async function uploadDmAttachmentFile(args: {
	file: File
	conversationId: string
}): Promise<{ fileObjectId: string; fileUrl: string }> {
	const err = validateDmAttachmentFile(args.file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", args.file)
	form.append("conversation_id", args.conversationId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/dm-attachment`, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return {
		fileObjectId: data.fileObjectId,
		fileUrl: dmFileUrlFromObjectId(data.fileObjectId),
	}
}
