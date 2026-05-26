import { env } from "@/env"

const MAX_BYTES = 20 * 1024 * 1024

export function validateMeetingDocumentFile(file: File): string | null {
	const mime = file.type.toLowerCase()
	if (mime !== "application/pdf") {
		return "Only PDF files are allowed (required for DocOnChain signing)."
	}
	if (file.size > MAX_BYTES) {
		return "File must be 20MB or smaller."
	}
	if (file.size <= 0) {
		return "File is empty."
	}
	return null
}

export async function uploadAppointmentAttachmentFile(args: {
	file: File
	subOrgId: string
}): Promise<{ fileObjectId: string }> {
	const err = validateMeetingDocumentFile(args.file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", args.file)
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
		let message = "Upload failed"
		try {
			const body = (await res.json()) as { message?: string | string[] }
			if (typeof body.message === "string") message = body.message
			else if (Array.isArray(body.message)) message = body.message.join(", ")
		} catch {
			/* ignore parse errors */
		}
		throw new Error(message)
	}

	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) {
		throw new Error("Upload succeeded but no file id was returned")
	}
	return { fileObjectId: data.fileObjectId }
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
}): Promise<unknown> {
	const err = validateMeetingDocumentFile(args.file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", args.file)
	form.append("document_name", args.documentName)
	form.append("document_type", args.documentType)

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
		let message = "Upload failed"
		try {
			const body = (await res.json()) as { message?: string | string[] }
			if (typeof body.message === "string") message = body.message
			else if (Array.isArray(body.message)) message = body.message.join(", ")
		} catch {
			/* ignore parse errors */
		}
		throw new Error(message)
	}

	return (await res.json()) as unknown
}
