import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_MAX_BYTES,
	validateMeetingDocumentSourceFile,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { env } from "@/env"

/** Keep in sync with `SESSION_RECORDING_MAX_BYTES` in apps/backend file-buckets.ts */
const MAX_RECORDING_BYTES = 4 * 1024 * 1024 * 1024

/** Validates a PDF ready for DocOnChain signing (post client-side conversion). */
export function validateMeetingDocumentFile(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): string | null {
	const limit = Math.max(1, Math.floor(maxBytes))
	const limitMb = Math.max(1, Math.floor(limit / (1024 * 1024)))
	const mime = file.type.toLowerCase()
	if (mime !== "application/pdf") {
		return "Only PDF files are allowed (required for Blockchain signing)."
	}
	if (file.size > limit) {
		return `File must be ${limitMb}MB or smaller.`
	}
	if (file.size <= 0) {
		return "File is empty."
	}
	return null
}

export async function prepareMeetingDocumentPdf(
	file: File,
	maxBytes: number = MEETING_DOCUMENT_MAX_BYTES
): Promise<File> {
	const sourceError = validateMeetingDocumentSourceFile(file, maxBytes)
	if (sourceError) throw new Error(sourceError)
	const pdf = await ensureMeetingDocumentPdf(file, maxBytes)
	const err = validateMeetingDocumentFile(pdf, maxBytes)
	if (err) throw new Error(err)
	return pdf
}

export type AppointmentUploadResult = {
	fileObjectId: string
	compression?: {
		agent: string
		status: string
		originalBytes: number
		finalBytes: number
		savedBytes: number
	}
}

function parseUploadResult(data: {
	fileObjectId?: string
	compression?: AppointmentUploadResult["compression"]
}): AppointmentUploadResult {
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return {
		fileObjectId: data.fileObjectId,
		...(data.compression ? { compression: data.compression } : {}),
	}
}

function formatUploadMiB(bytes: number): string {
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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
		/* ignore parse errors */
	}
	return `Upload failed (${res.status})`
}

function normalizeRecordingFileType(blob: Blob, filename: string): string {
	const raw = (blob.type ?? "").trim().toLowerCase()
	const base = raw.split(";")[0]?.trim() ?? ""
	if (base.startsWith("video/") || base.startsWith("audio/")) return base
	if (base === "application/webm") return "video/webm"
	if (filename.toLowerCase().endsWith(".mp4")) return "video/mp4"
	return "video/webm"
}

export async function uploadAppointmentAttachmentFile(args: {
	file: File
	subOrgId: string
}): Promise<AppointmentUploadResult> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("bucket", "qlegal-documents")
	form.append("purpose", "appointment_attachment")
	form.append("sub_org_id", args.subOrgId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files?sub_org_id=${encodeURIComponent(args.subOrgId)}`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return parseUploadResult(
		(await res.json()) as {
			fileObjectId?: string
			compression?: AppointmentUploadResult["compression"]
		}
	)
}

export async function uploadMeetingRecordingFile(args: {
	file: File
	appointmentId: string
	fileName: string
}): Promise<{ fileObjectId: string }> {
	const mimeType = normalizeRecordingFileType(args.file, args.fileName)
	if (!mimeType.startsWith("video/") && !mimeType.startsWith("audio/")) {
		throw new Error("Only video recording files are allowed.")
	}
	if (args.file.size <= 0) {
		throw new Error("Recording file is empty.")
	}
	if (args.file.size > MAX_RECORDING_BYTES) {
		const maxGb = (MAX_RECORDING_BYTES / (1024 * 1024 * 1024)).toFixed(0)
		throw new Error(
			`Recording is too large (${formatUploadMiB(args.file.size)}). Maximum size is ${maxGb} GB — try a shorter capture or lower screen resolution.`
		)
	}

	const uploadFile =
		args.file.type === mimeType
			? args.file
			: new File([args.file], args.fileName, {
					type: mimeType,
					lastModified: args.file.lastModified,
				})

	const form = new FormData()
	form.append("file", uploadFile, args.fileName)
	form.append("file_name", args.fileName)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/appointments/${encodeURIComponent(args.appointmentId)}/meeting-recordings/upload`
	const res = await fetch(url, {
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
	return { fileObjectId: data.fileObjectId }
}

/**
 * Upload a document-review attachment for a specific notary. Clients use this
 * to attach files without needing a sub-org on their own profile — the server
 * places the file under the picked notary's sub-org.
 */
export async function uploadDocumentReviewFile(args: {
	file: File
	notaryId: string
	/**
	 * `notarization` has the server check the ENP before storing the file (T-007): a revoked or
	 * unapproved ENP is refused up front, so nothing is left behind if the request can't be made.
	 */
	purpose?: "notarization" | "consultation"
}): Promise<AppointmentUploadResult> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("notary_id", args.notaryId)
	if (args.purpose) form.append("purpose", args.purpose)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files/for-notary`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return parseUploadResult(
		(await res.json()) as {
			fileObjectId?: string
			compression?: AppointmentUploadResult["compression"]
		}
	)
}

/**
 * Secretary uploads a review attachment owned by the client under the assigned ENP.
 */
export async function uploadDocumentReviewFileOnBehalf(args: {
	file: File
	notaryId: string
	clientUserId: string
}): Promise<AppointmentUploadResult> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("notary_id", args.notaryId)
	form.append("client_user_id", args.clientUserId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files/for-notary-on-behalf`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return parseUploadResult(
		(await res.json()) as {
			fileObjectId?: string
			compression?: AppointmentUploadResult["compression"]
		}
	)
}

/** ENP uploads a prepared document owned by one of their clients (upload + quote in one step). */
export async function uploadDocumentReviewFileForClient(args: {
	file: File
	clientUserId: string
	clientEmail?: string
}): Promise<AppointmentUploadResult> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("client_user_id", args.clientUserId)
	if (args.clientEmail) form.append("client_email", args.clientEmail)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files/for-client`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return parseUploadResult(
		(await res.json()) as {
			fileObjectId?: string
			compression?: AppointmentUploadResult["compression"]
		}
	)
}

/** Open-pool principal upload — no notary selected yet. */
export async function uploadOpenDocumentFile(args: {
	file: File
}): Promise<AppointmentUploadResult> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files/for-open-upload`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return parseUploadResult(
		(await res.json()) as {
			fileObjectId?: string
			compression?: AppointmentUploadResult["compression"]
		}
	)
}

/**
 * Principal/client upload helper. Hits the appointment-scoped endpoint that
 * uploads the file into the ENP's sub-org without provisioning a DocOnChain
 * project — the ENP creates the signing project from the document card.
 */
export async function uploadPrincipalMeetingDocumentFile(args: {
	file: File
	appointmentId: string
	documentName: string
	documentType: string
	enpDocumentTypeId?: string
}): Promise<unknown> {
	const file = await prepareMeetingDocumentPdf(args.file)

	const form = new FormData()
	form.append("file", file)
	form.append("document_name", args.documentName)
	form.append("document_type", args.documentType)
	if (args.enpDocumentTypeId) {
		form.append("enp_document_type_id", args.enpDocumentTypeId)
	}

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/appointments/${encodeURIComponent(
		args.appointmentId
	)}/meeting-documents/principal-upload`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})

	if (!res.ok) {
		throw new Error(await readUploadErrorMessage(res))
	}

	return (await res.json()) as unknown
}
