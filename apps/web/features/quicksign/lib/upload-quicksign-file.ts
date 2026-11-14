import { prepareMeetingDocumentPdf } from "@/features/appointments/lib/upload-appointment-file"
import { env } from "@/env"

export async function uploadQuicksignOriginalFile(args: {
	file: File
	subOrgId: string
}): Promise<{ fileObjectId: string }> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("bucket", "qlegal-documents")
	form.append("purpose", "qs_original")
	form.append("sub_org_id", args.subOrgId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files?sub_org_id=${encodeURIComponent(args.subOrgId)}`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		let body: unknown = null
		try {
			body = await res.json()
		} catch {
			/* ignore parse errors */
		}
		throw uploadFailure(body)
	}

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return { fileObjectId: data.fileObjectId }
}

/**
 * The error the upload endpoint answered with, as an `Error` whose message is safe to show.
 *
 * The API wraps errors as `{ success: false, error: { code, message, details?: { code } } }`
 * (older routes answered `{ message }`). A refused PDF (QUA-629) carries a user-facing message and
 * a code such as `PDF_ENCRYPTED`; reading only `body.message` showed "Upload failed" instead.
 */
export function uploadFailure(body: unknown): Error & { code?: string } {
	let message = "Upload failed"
	let code: string | undefined
	if (body && typeof body === "object") {
		const record = body as Record<string, unknown>
		const nested = record.error && typeof record.error === "object" ? record.error : null
		const source = (nested ?? record) as Record<string, unknown>
		const text = source.message
		if (typeof text === "string" && text.trim()) message = text.trim()
		else if (Array.isArray(text) && text.length > 0) message = text.join(", ")
		const details = source.details as Record<string, unknown> | undefined
		if (typeof details?.code === "string") code = details.code
	}
	return Object.assign(new Error(message), code ? { code } : {})
}
