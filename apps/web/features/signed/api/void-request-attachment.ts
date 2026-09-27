import { env } from "@/env"

export const VOID_REQUEST_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

export function validateVoidRequestAttachment(file: File): string | null {
	const isPdf =
		file.type.toLowerCase() === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
	if (!isPdf) return "Attach a PDF file."
	if (file.size <= 0) return "File is empty."
	if (file.size > VOID_REQUEST_ATTACHMENT_MAX_BYTES) return "PDF must be 10MB or smaller."
	return null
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

export async function uploadVoidRequestAttachment(args: {
	file: File
	appointmentId: string
	documentFileId: string
}): Promise<string> {
	const err = validateVoidRequestAttachment(args.file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", args.file)
	form.append("appointment_id", args.appointmentId)
	form.append("document_file_id", args.documentFileId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/void-request-attachment`, {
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
	return data.fileObjectId
}
