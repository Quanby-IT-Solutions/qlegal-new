import { env } from "@/env"

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"])

export const QUOTE_PAYMENT_PROOF_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp"

export function validateQuotePaymentProofFile(file: File): string | null {
	if (!ALLOWED_MIME.has(file.type.toLowerCase())) {
		return "Upload a PDF, PNG, JPG, or WEBP file."
	}
	if (file.size <= 0) return "File is empty."
	if (file.size > MAX_BYTES) return "File must be 10MB or smaller."
	return null
}

export async function readUploadErrorMessage(res: Response): Promise<string> {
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

/** Uploads the client's proof of an external quote payment (receipt or screenshot). */
export async function uploadQuotePaymentProof(
	appointmentId: string,
	file: File
): Promise<{ fileObjectId: string }> {
	const err = validateQuotePaymentProofFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)
	form.append("appointment_id", appointmentId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/quote-payment-proof-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
