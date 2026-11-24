import type { AdminUploadEnpCommissionCertificateResult } from "@repo/contracts"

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

/** A refused superadmin upload on behalf: the HTTP status and the server's `code`, when any. */
export class AdminCertificateUploadError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code: string | null
	) {
		super(message)
		this.name = "AdminCertificateUploadError"
	}
}

/**
 * Superadmin uploads a commission certificate for a user; the server approves it at once (T-007
 * scope addition). Same file checks as the user's own upload. `replace` must be set to replace a
 * pending or approved certificate, and `clearRevocation` while a revocation is active; a `409`
 * carries `commission_certificate_replace_required`,
 * `commission_certificate_revocation_clear_required` or `commission_certificate_changed` as its
 * `code`.
 */
export async function adminUploadEnpCommissionCertificate(args: {
	userId: string
	file: File
	replace: boolean
	clearRevocation?: boolean
	expectedRevision?: string
}): Promise<AdminUploadEnpCommissionCertificateResult> {
	const err = validateEnpCommissionCertificateFile(args.file)
	if (err) throw new AdminCertificateUploadError(err, 400, null)

	const form = new FormData()
	form.append("file", args.file)
	form.append("userId", args.userId)
	form.append("replace", args.replace ? "true" : "false")
	form.append("clearRevocation", args.clearRevocation ? "true" : "false")
	if (args.expectedRevision) form.append("expectedRevision", args.expectedRevision)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/admin/enp-commission-certificate-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) {
		let code: string | null = null
		let message = `Upload failed (${res.status})`
		try {
			const body = (await res.json()) as {
				message?: string | string[]
				error?: { message?: string | string[]; details?: { code?: unknown } }
			}
			const raw = body.error?.message ?? body.message
			if (typeof raw === "string" && raw.trim()) message = raw.trim()
			else if (Array.isArray(raw) && raw.length > 0) message = raw.join(", ")
			if (typeof body.error?.details?.code === "string") code = body.error.details.code
		} catch {
			/* not JSON */
		}
		throw new AdminCertificateUploadError(message, res.status, code)
	}
	return (await res.json()) as AdminUploadEnpCommissionCertificateResult
}
