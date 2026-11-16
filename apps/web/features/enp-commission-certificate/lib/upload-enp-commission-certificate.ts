import { env } from "@/env"

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"])

export const ENP_COMMISSION_CERTIFICATE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp"

export function validateEnpCommissionCertificateFile(file: File): string | null {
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

/** Uploads / replaces the commission status certificate (pending review, or approved replace). */
export async function uploadEnpCommissionCertificate(
	file: File
): Promise<{ fileObjectId: string; status: "pending" | "approved" }> {
	const err = validateEnpCommissionCertificateFile(file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", file)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/enp-commission-certificate-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readUploadErrorMessage(res))

	const data = (await res.json()) as {
		fileObjectId?: string
		status?: "pending" | "approved"
	}
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return {
		fileObjectId: data.fileObjectId,
		status: data.status === "approved" ? "approved" : "pending",
	}
}
