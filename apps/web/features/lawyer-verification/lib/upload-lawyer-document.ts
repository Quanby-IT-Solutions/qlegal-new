import { env } from "@/env"

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"])

export const LAWYER_DOCUMENT_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp"

export type LawyerDocumentPurpose =
	| "lawyer_ibp_card"
	| "lawyer_mcle_certificate"
	| "lawyer_ptr_receipt"

export function validateLawyerDocumentFile(file: File): string | null {
	if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
		return "Upload a PDF, PNG, JPG, or WEBP file."
	}
	if (file.size <= 0) return "File is empty."
	if (file.size > MAX_BYTES) return "File must be 10MB or smaller."
	return null
}

async function readUploadErrorMessage(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as {
			message?: string | string[]
			error?: { message?: string | string[] }
		}
		const message = body.error?.message ?? body.message
		if (typeof message === "string" && message.trim()) return message.trim()
		if (Array.isArray(message) && message.length > 0) return message.join(", ")
	} catch {
		/* not JSON */
	}
	return `Upload failed (${res.status})`
}

export async function uploadLawyerDocument(
	file: File,
	purpose: LawyerDocumentPurpose
): Promise<{ fileObjectId: string }> {
	const err = validateLawyerDocumentFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)
	form.append("purpose", purpose)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/lawyer-document-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}

export async function submitLawyerVerification(): Promise<{ status: "pending" }> {
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/lawyer-verification-submit`, {
		method: "POST",
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))
	return (await res.json()) as { status: "pending" }
}
